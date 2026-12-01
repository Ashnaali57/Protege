import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { apiRequest, appendPickedFile, getApiBaseUrl } from '../api/client';
import { getPgGalleryImages } from '../assets/media';
import { useAuth } from '../context/AuthContext';
import { PgListing, SafetyDocument } from '../types';
import { colors, radius, spacing } from '../theme/tokens';
import {
  Banner,
  Card,
  EmptyState,
  OutlineButton,
  PrimaryButton,
  SafetyBadge,
  StarRatingPicker,
  StatusPill,
  TextField,
} from '../components/UI';

type DetailTab = 'records' | 'lease' | 'reviews' | 'eco';

export const PgDetailScreen: React.FC<{
  pgId: string;
  onBack: () => void;
  onNavigateTab?: (tab: string) => void;
}> = ({ pgId, onBack, onNavigateTab }) => {
  const { user } = useAuth();
  const [pg, setPg] = useState<PgListing | null>(null);
  const [hygieneStats, setHygieneStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('records');
  const [galleryIndex, setGalleryIndex] = useState(0);

  // Interactive Document Inspector Modal
  const [inspectedDoc, setInspectedDoc] = useState<SafetyDocument | null>(null);

  // Interactive Room Selector for Lease cost estimator
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  // Interactive Review Filter & Helpful toggle
  const [reviewFilterMin, setReviewFilterMin] = useState<number>(0);
  const [helpfulMap, setHelpfulMap] = useState<Record<string, boolean>>({});

  // Review modal state
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [verificationMethod, setVerificationMethod] = useState<'INSTITUTIONAL_EMAIL' | 'PAST_LEASE'>(
    'INSTITUTIONAL_EMAIL'
  );
  const [collegeEmail, setCollegeEmail] = useState(
    user?.studentProfile?.institutionalEmail || user?.email || ''
  );
  const [stayDuration, setStayDuration] = useState('Stayed 6 months');
  const [leaseAsset, setLeaseAsset] = useState<any>(null);
  const [overallRating, setOverallRating] = useState(5);
  const [cleanlinessRating, setCleanlinessRating] = useState(5);
  const [safetyRating, setSafetyRating] = useState(5);
  const [landlordRating, setLandlordRating] = useState(4);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Hygiene Poll modal state
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollClean, setPollClean] = useState(5);
  const [pollWater, setPollWater] = useState(5);
  const [pollKitchen, setPollKitchen] = useState(4);
  const [pollWaste, setPollWaste] = useState(4);
  const [pollOverallClean, setPollOverallClean] = useState(true);
  const [pollComment, setPollComment] = useState('');
  const [submittingPoll, setSubmittingPoll] = useState(false);

  // Complaint modal state
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [compCategory, setCompCategory] = useState('FIRE_HAZARD');
  const [compSeverity, setCompSeverity] = useState('HIGH');
  const [compTitle, setCompTitle] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [submittingComp, setSubmittingComp] = useState(false);

  const [creatingDeposit, setCreatingDeposit] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<{ listing: PgListing; hygieneStats: any }>(`/api/pgs/${pgId}`);
      setPg(res.listing);
      setHygieneStats(res.hygieneStats);
      if (res.listing.rooms && res.listing.rooms.length > 0 && !selectedRoomId) {
        setSelectedRoomId(res.listing.rooms[0].id);
      }
    } catch (e: any) {
      setError(e.message || 'Could not load PG details');
    } finally {
      setLoading(false);
    }
  }, [pgId, selectedRoomId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleOpenDocument = async (fileUrl: string) => {
    const base = await getApiBaseUrl();
    await Linking.openURL(`${base}${fileUrl}`);
  };

  const handleCreateDepositTracking = async () => {
    if (!pg) return;
    const chosenRoom = pg.rooms?.find((r) => r.id === selectedRoomId);
    setCreatingDeposit(true);
    setError(null);
    try {
      await apiRequest('/api/deposits/agreements', {
        method: 'POST',
        body: {
          pgId: pg.id,
          roomId: chosenRoom?.id,
          monthlyRent: chosenRoom?.monthlyRent ?? pg.monthlyRentMin,
          securityDeposit: chosenRoom?.securityDeposit ?? pg.securityDeposit,
          noticePeriodDays: pg.noticePeriodDays,
          leaseTermMonths: pg.leaseTermMonths,
        },
      });
      setNotice('Lease & Deposit tracking record created! Opening Fairness Deposit Dashboard...');
      setTimeout(() => {
        onNavigateTab?.('deposits');
      }, 900);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setCreatingDeposit(false);
    }
  };

  const handlePickLease = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    if (!res.canceled && res.assets?.[0]) {
      setLeaseAsset(res.assets[0]);
    }
  };

  const handleSubmitReview = async () => {
    if (!pg) return;
    if (reviewComment.trim().length < 10) {
      setError('Please write at least 10 characters in your review.');
      return;
    }
    setSubmittingReview(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('pgId', pg.id);
      form.append('verificationMethod', verificationMethod);
      form.append('collegeEmailUsed', collegeEmail.trim());
      form.append('stayDurationText', stayDuration.trim() || 'Verified stay');
      form.append('overallRating', String(overallRating));
      form.append('cleanlinessRating', String(cleanlinessRating));
      form.append('safetyRating', String(safetyRating));
      form.append('landlordResponsivenessRating', String(landlordRating));
      form.append('comment', reviewComment.trim());
      if (verificationMethod === 'PAST_LEASE' && leaseAsset) {
        await appendPickedFile(form, 'leaseProof', leaseAsset);
      }

      await apiRequest('/api/reviews', {
        method: 'POST',
        body: form,
        isFormData: true,
      });
      setShowReviewModal(false);
      setReviewComment('');
      setNotice(
        verificationMethod === 'INSTITUTIONAL_EMAIL'
          ? 'Verified review published!'
          : 'Review submitted! Lease proof will be verified by a human reviewer if not already on file.'
      );
      await loadDetail();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleReportReview = async (reviewId: string) => {
    try {
      await apiRequest(`/api/reviews/${reviewId}/report`, {
        method: 'POST',
        body: { reason: 'Reported by user for moderation check' },
      });
      setNotice('Review reported to human moderators.');
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleSubmitPoll = async () => {
    if (!pg) return;
    setSubmittingPoll(true);
    setError(null);
    try {
      await apiRequest('/api/eco/polls', {
        method: 'POST',
        body: {
          pgId: pg.id,
          cleanlinessScore: pollClean,
          waterQualityScore: pollWater,
          kitchenHygieneScore: pollKitchen,
          wasteDisposalScore: pollWaste,
          overallClean: pollOverallClean,
          comment: pollComment.trim() || undefined,
        },
      });
      setShowPollModal(false);
      setPollComment('');
      setNotice('Weekly hygiene poll vote recorded! Eco Score recalculated.');
      await loadDetail();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmittingPoll(false);
    }
  };

  const handleSubmitComplaint = async () => {
    if (!pg) return;
    if (compTitle.trim().length < 4 || compDesc.trim().length < 10) {
      setError('Please provide a clear title and description (min 10 chars).');
      return;
    }
    setSubmittingComp(true);
    setError(null);
    try {
      await apiRequest('/api/complaints', {
        method: 'POST',
        body: {
          pgId: pg.id,
          category: compCategory,
          severity: compSeverity,
          title: compTitle.trim(),
          description: compDesc.trim(),
        },
      });
      setShowComplaintModal(false);
      setCompTitle('');
      setCompDesc('');
      setNotice('Problem report logged and sent to Landlord + Union/Verifier Admin.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmittingComp(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.forest} />
      </View>
    );
  }

  if (!pg) {
    return (
      <View style={styles.center}>
        <Banner type="error" text={error || 'PG not found'} />
        <OutlineButton title="Back" onPress={onBack} />
      </View>
    );
  }

  const gallery = getPgGalleryImages(pg);
  const currentPhoto = gallery[galleryIndex] || gallery[0];
  const breakdown = pg.safetyScoreRecord?.breakdownJson
    ? JSON.parse(pg.safetyScoreRecord.breakdownJson)
    : null;
  const docs = pg.safetyDocuments || [];
  const verifiedCount = docs.filter((d) => d.status === 'VERIFIED').length;
  const activeRoom = pg.rooms?.find((r) => r.id === selectedRoomId) || null;
  const estRent = activeRoom?.monthlyRent ?? pg.monthlyRentMin;
  const estDeposit = activeRoom?.securityDeposit ?? pg.securityDeposit;
  const filteredReviews = (pg.reviews || []).filter((r) => r.overallRating >= reviewFilterMin);

  return (
    <View style={{ flex: 1, backgroundColor: colors.sageBg }}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={colors.ink} />
          <Text style={styles.backText}>All PGs</Text>
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          {pg.landlord?.phone ? (
            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:${pg.landlord!.phone!.replace(/\s+/g, '')}`)}
              style={styles.callBtn}
            >
              <Ionicons name="call-outline" size={15} color={colors.forest} />
              <Text style={styles.callBtnText}>Call Owner</Text>
            </TouchableOpacity>
          ) : null}
          {user?.role === 'STUDENT' ? (
            <TouchableOpacity onPress={() => setShowComplaintModal(true)} style={styles.reportBtn}>
              <Ionicons name="flag-outline" size={16} color={colors.danger} />
              <Text style={styles.reportBtnText}>Report Issue</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {/* Interactive Photo Gallery Header */}
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <View style={styles.galleryHero}>
            <Image source={currentPhoto.source} style={styles.galleryImg} resizeMode="cover" />
            <View style={styles.galleryTag}>
              <Text style={styles.galleryTagText}>{currentPhoto.label}</Text>
            </View>
          </View>
          <View style={styles.thumbStrip}>
            {gallery.map((g, idx) => (
              <TouchableOpacity
                key={g.key}
                onPress={() => setGalleryIndex(idx)}
                style={[styles.thumbBtn, galleryIndex === idx && styles.thumbBtnActive]}
              >
                <Image source={g.source} style={styles.thumbImg} resizeMode="cover" />
                <Text style={[styles.thumbLbl, galleryIndex === idx && { color: colors.forest }]}>
                  {g.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ padding: spacing.md }}>
            <Text style={styles.area}>{pg.area} · {pg.genderPolicy}</Text>
            <Text style={styles.title}>{pg.name}</Text>
            <Text style={styles.address}>{pg.address}</Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
              <SafetyBadge status={pg.verificationStatus} score={pg.safetyScore} />
              {pg.ecoBadgeEligible ? (
                <View style={styles.ecoPill}>
                  <Ionicons name="leaf" size={12} color={colors.verified} />
                  <Text style={styles.ecoPillText}>Eco {pg.ecoScore}/100</Text>
                </View>
              ) : null}
            </View>
          </View>
        </Card>

        {pg.verificationStatus !== 'VERIFIED' ? (
          <Banner
            type="warning"
            text="Caution: This PG is NOT officially verified safe. Never pay a deposit until all core safety clearances are human-verified."
          />
        ) : null}

        {notice ? <Banner type="success" text={notice} /> : null}
        {error ? <Banner type="error" text={error} /> : null}

        {/* 4 Inner Tabs matching Thunkable prototype (Records, Lease, Reviews, Eco) */}
        <View style={styles.innerTabs}>
          {(['records', 'lease', 'reviews', 'eco'] as DetailTab[]).map((t) => (
            <TouchableOpacity
              key={t}
              style={[styles.innerTab, activeTab === t && styles.innerTabActive]}
              onPress={() => setActiveTab(t)}
            >
              <Text style={[styles.innerTabText, activeTab === t && styles.innerTabTextActive]}>
                {t === 'records'
                  ? 'Records'
                  : t === 'lease'
                  ? 'Lease'
                  : t === 'reviews'
                  ? 'Reviews'
                  : 'Eco'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {activeTab === 'records' ? (
          <>
            <Card>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionH}>Safety Compliance Score</Text>
                <Text style={styles.bigScore}>{pg.safetyScore} / 100</Text>
              </View>
              <Text style={styles.mutedText}>
                Explainable score calculated solely from human-verified, unexpired clearances ({verifiedCount} of {docs.length} submitted papers verified).
              </Text>
              {breakdown?.criteria?.map((c: any) => (
                <View key={c.key} style={styles.criteriaRow}>
                  <Ionicons
                    name={c.verified ? 'checkmark-circle' : 'ellipse-outline'}
                    size={16}
                    color={c.verified ? colors.verified : colors.muted}
                  />
                  <Text style={styles.criteriaLabel}>{c.label}</Text>
                  <Text style={styles.criteriaPts}>{c.earned}/{c.max}</Text>
                </View>
              ))}
            </Card>

            <Card>
              <Text style={styles.sectionH}>Required Safety Papers (Tap any to inspect)</Text>
              {docs.length === 0 ? (
                <EmptyState
                  title="No safety documents uploaded yet"
                  subtitle="Landlord must upload Fire NOC, Structural, Electricity & Water papers."
                />
              ) : (
                docs.map((doc) => {
                  const aiFlags = doc.aiFlagsJson ? JSON.parse(doc.aiFlagsJson) : [];
                  return (
                    <TouchableOpacity
                      key={doc.id}
                      style={styles.docItem}
                      onPress={() => setInspectedDoc(doc)}
                      activeOpacity={0.75}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={styles.docTitle}>{doc.title}</Text>
                        <StatusPill status={doc.status} />
                      </View>
                      <Text style={styles.docMeta}>
                        {doc.issuerName || 'Issuer not stated'} · Ref: {doc.referenceNumber || 'N/A'}
                      </Text>
                      {doc.expiresAt ? (
                        <Text style={styles.docMeta}>
                          Valid until: {new Date(doc.expiresAt).toLocaleDateString()}
                        </Text>
                      ) : null}
                      {doc.aiFlagged ? (
                        <View style={styles.aiFlagBox}>
                          <Text style={styles.aiFlagTitle}>
                            AI Pre-Check Flag ({doc.aiRiskLevel} Risk) — Human Decision Required:
                          </Text>
                          {aiFlags.map((f: any, idx: number) => (
                            <Text key={idx} style={styles.aiFlagItem}>• {f.message}</Text>
                          ))}
                        </View>
                      ) : null}
                      {doc.verifierNotes ? (
                        <Text style={styles.verifierNote}>
                          Human Verifier Note: {doc.verifierNotes}
                        </Text>
                      ) : null}
                      <View style={styles.previewLink}>
                        <Ionicons name="search-circle-outline" size={16} color={colors.forest} />
                        <Text style={styles.previewLinkText}>Tap to inspect AI & Verifier Record</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </Card>
          </>
        ) : null}

        {activeTab === 'lease' ? (
          <>
            <Card>
              <Text style={styles.leaseHeading}>Know the terms before you pay.</Text>
              {(pg.rooms || []).length > 0 ? (
                <>
                  <Text style={styles.inputLbl}>Select Room Option to Calculate Move-In Cost:</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {pg.rooms!.map((r) => (
                      <TouchableOpacity
                        key={r.id}
                        style={[
                          styles.smallChip,
                          selectedRoomId === r.id && styles.smallChipActive,
                        ]}
                        onPress={() => setSelectedRoomId(r.id)}
                      >
                        <Text
                          style={[
                            styles.smallChipText,
                            selectedRoomId === r.id && { color: '#FFFFFF' },
                          ]}
                        >
                          Rm {r.roomNumber} · {r.sharingType} (₹{r.monthlyRent.toLocaleString()})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : null}

              <View style={styles.rentHighlight}>
                <Text style={styles.rentLabel}>Monthly rent</Text>
                <Text style={styles.rentAmount}>₹{estRent.toLocaleString()}</Text>
                <Text style={styles.rentLabel}>
                  per month {pg.mealsIncluded ? '· meals included' : '· meals optional'} · First move-in total: ₹{(estRent + estDeposit).toLocaleString()}
                </Text>
              </View>

              <View style={styles.termRow}>
                <Text style={styles.termKey}>Refundable security deposit</Text>
                <Text style={styles.termVal}>₹{estDeposit.toLocaleString()}</Text>
              </View>
              <View style={styles.termRow}>
                <Text style={styles.termKey}>Notice period</Text>
                <Text style={styles.termVal}>{pg.noticePeriodDays} days</Text>
              </View>
              <View style={styles.termRow}>
                <Text style={styles.termKey}>Lease term</Text>
                <Text style={styles.termVal}>{pg.leaseTermMonths} months</Text>
              </View>
              <View style={styles.termRow}>
                <Text style={styles.termKey}>Emergency exits / Basement</Text>
                <Text style={styles.termVal}>
                  {pg.emergencyExitCount} exits · {pg.hasBasement ? 'Has basement' : 'No basement'}
                </Text>
              </View>

              <Text style={[styles.sectionH, { marginTop: 12 }]}>Deposit refund conditions</Text>
              <Text style={styles.mutedText}>{pg.depositRefundConditions}</Text>

              {user?.role === 'STUDENT' ? (
                <PrimaryButton
                  title="Record Lease & Track 3-Party Deposit"
                  onPress={handleCreateDepositTracking}
                  loading={creatingDeposit}
                  style={{ marginTop: 14 }}
                />
              ) : null}
            </Card>
          </>
        ) : null}

        {activeTab === 'reviews' ? (
          <>
            <Card>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.sectionH}>Student reviews</Text>
                  <Text style={styles.mutedText}>Ratings from students with a verified stay.</Text>
                </View>
                <View style={styles.ratingBox}>
                  <Text style={styles.ratingBig}>
                    {pg.reviewCount > 0 ? pg.averageRating.toFixed(1) : '—'}
                  </Text>
                  <Text style={styles.docMeta}>{pg.reviewCount} verified</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                {[
                  { k: 0, l: 'All Reviews' },
                  { k: 5, l: '5 ★ Only' },
                  { k: 4, l: '4+ ★' },
                ].map((f) => (
                  <TouchableOpacity
                    key={f.k}
                    style={[styles.smallChip, reviewFilterMin === f.k && styles.smallChipActive]}
                    onPress={() => setReviewFilterMin(f.k)}
                  >
                    <Text
                      style={[
                        styles.smallChipText,
                        reviewFilterMin === f.k && { color: '#FFFFFF' },
                      ]}
                    >
                      {f.l}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {user?.role === 'STUDENT' ? (
                <PrimaryButton
                  title="Verify Stay & Write Review"
                  onPress={() => setShowReviewModal(true)}
                  style={{ marginTop: 10 }}
                />
              ) : null}
            </Card>

            {filteredReviews.length === 0 ? (
              <EmptyState
                title="No matching verified reviews"
                subtitle="Only students verified via institutional email or past lease can post reviews."
              />
            ) : (
              filteredReviews.map((rev) => {
                const isHelpful = Boolean(helpfulMap[rev.id]);
                return (
                  <Card key={rev.id}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.docTitle}>{rev.student?.name || 'Verified Student'}</Text>
                      <View style={styles.verifiedStayBadge}>
                        <Ionicons name="checkmark" size={12} color={colors.verified} />
                        <Text style={styles.verifiedStayText}>Verified stay</Text>
                      </View>
                    </View>
                    <Text style={styles.docMeta}>
                      {new Date(rev.createdAt).toLocaleDateString()} · {rev.stayDurationText}
                    </Text>
                    <Text style={styles.starsLine}>
                      {'★'.repeat(rev.overallRating)}{'☆'.repeat(5 - rev.overallRating)}  (Clean: {rev.cleanlinessRating} · Safety: {rev.safetyRating} · Support: {rev.landlordResponsivenessRating})
                    </Text>
                    <Text style={styles.reviewBody}>{rev.comment}</Text>
                    <View style={[styles.rowBetween, { marginTop: 10 }]}>
                      <TouchableOpacity
                        style={styles.helpfulBtn}
                        onPress={() => setHelpfulMap((p) => ({ ...p, [rev.id]: !p[rev.id] }))}
                      >
                        <Ionicons
                          name={isHelpful ? 'thumbs-up' : 'thumbs-up-outline'}
                          size={14}
                          color={colors.forest}
                        />
                        <Text style={styles.helpfulText}>
                          {isHelpful ? 'Helpful (1)' : 'Helpful'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleReportReview(rev.id)}>
                        <Text style={styles.reportSmall}>Report inappropriate review</Text>
                      </TouchableOpacity>
                    </View>
                  </Card>
                );
              })
            )}
          </>
        ) : null}

        {activeTab === 'eco' ? (
          <>
            <View style={styles.ecoBanner}>
              <Text style={styles.ecoBannerTitle}>
                {pg.ecoBadgeEligible
                  ? `Eco-Health Compliant · ${pg.ecoScore}/100`
                  : `Eco checks pending · ${pg.ecoScore}/100`}
              </Text>
              <Text style={styles.ecoBannerSub}>
                Rebate eligibility requires official MCD approval; this app does not grant rebates.
              </Text>
            </View>

            <Card>
              <Text style={styles.sectionH}>Student hygiene poll</Text>
              <Text style={styles.mutedText}>How clean are shared spaces?</Text>
              <View style={styles.pollStatRow}>
                <Text style={styles.pollPct}>{hygieneStats?.cleanPercentage ?? 0}%</Text>
                <Text style={styles.mutedText}>
                  rated clean or very clean ({hygieneStats?.totalResponses ?? 0} responses)
                </Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${hygieneStats?.cleanPercentage ?? 0}%` },
                  ]}
                />
              </View>
              {user?.role === 'STUDENT' ? (
                <OutlineButton
                  title="Vote in This Week's Hygiene Poll"
                  icon="checkmark-done-outline"
                  onPress={() => setShowPollModal(true)}
                  style={{ marginTop: 12 }}
                />
              ) : null}
            </Card>

            <Card>
              <Text style={styles.sectionH}>Verified utility bills & walkthrough</Text>
              {(pg.utilityRecords || []).length === 0 ? (
                <EmptyState
                  title="No sustainability records uploaded"
                  subtitle="Landlord can submit DJB water bills, BSES/TPDDL electricity bills, and walkthrough video."
                />
              ) : (
                pg.utilityRecords!.map((u) => (
                  <View key={u.id} style={styles.docItem}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.docTitle}>{u.providerName}</Text>
                      <StatusPill status={u.status} />
                    </View>
                    <Text style={styles.docMeta}>
                      {u.recordType.replace(/_/g, ' ')} · Month: {u.billingMonth}
                      {u.amountInr ? ` · ₹${u.amountInr}` : ''}
                    </Text>
                    {u.verifierNotes ? (
                      <Text style={styles.verifierNote}>{u.verifierNotes}</Text>
                    ) : null}
                  </View>
                ))
              )}
            </Card>
          </>
        ) : null}
      </ScrollView>

      {/* Interactive Document Inspector Modal */}
      <Modal
        visible={Boolean(inspectedDoc)}
        animationType="slide"
        onRequestClose={() => setInspectedDoc(null)}
      >
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Safety Document Inspector</Text>
            <TouchableOpacity onPress={() => setInspectedDoc(null)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          {inspectedDoc ? (
            <Card style={{ marginTop: 14 }}>
              <StatusPill status={inspectedDoc.status} />
              <Text style={[styles.title, { fontSize: 19, marginTop: 8 }]}>
                {inspectedDoc.title}
              </Text>
              <Text style={styles.docMeta}>Type: {inspectedDoc.docType.replace(/_/g, ' ')}</Text>
              <Text style={styles.docMeta}>Issuer: {inspectedDoc.issuerName || 'N/A'}</Text>
              <Text style={styles.docMeta}>Reference #: {inspectedDoc.referenceNumber || 'N/A'}</Text>
              <Text style={styles.docMeta}>File: {inspectedDoc.originalFileName}</Text>
              {inspectedDoc.expiresAt ? (
                <Text style={[styles.docMeta, { color: colors.forest, fontWeight: '700' }]}>
                  Expires: {new Date(inspectedDoc.expiresAt).toLocaleDateString()}
                </Text>
              ) : null}

              <View style={{ marginTop: 12 }}>
                <Text style={styles.sectionH}>AI CV Pre-Check Summary</Text>
                <Text style={styles.mutedText}>
                  {inspectedDoc.aiSummary || 'No AI summary recorded.'}
                </Text>
              </View>

              {inspectedDoc.verifierNotes ? (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.sectionH}>Human Verifier Decision Note</Text>
                  <Text style={styles.verifierNote}>{inspectedDoc.verifierNotes}</Text>
                </View>
              ) : null}

              {user ? (
                <PrimaryButton
                  title="Open / Download Raw Document File"
                  onPress={() => handleOpenDocument(inspectedDoc.fileUrl)}
                  style={{ marginTop: 16 }}
                />
              ) : null}
            </Card>
          ) : null}
        </ScrollView>
      </Modal>

      {/* Verify Stay & Write Review Modal */}
      <Modal visible={showReviewModal} animationType="slide" onRequestClose={() => setShowReviewModal(false)}>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Confirm Stay & Review</Text>
            <TouchableOpacity onPress={() => setShowReviewModal(false)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <Text style={styles.mutedText}>
            Only verified students with an institutional email or past lease record can review {pg.name}.
          </Text>

          <View style={{ flexDirection: 'row', gap: 8, marginVertical: 12 }}>
            <TouchableOpacity
              style={[
                styles.methodChip,
                verificationMethod === 'INSTITUTIONAL_EMAIL' && styles.methodChipActive,
              ]}
              onPress={() => setVerificationMethod('INSTITUTIONAL_EMAIL')}
            >
              <Text style={styles.methodText}>Institutional Email</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.methodChip,
                verificationMethod === 'PAST_LEASE' && styles.methodChipActive,
              ]}
              onPress={() => setVerificationMethod('PAST_LEASE')}
            >
              <Text style={styles.methodText}>Past Lease Record</Text>
            </TouchableOpacity>
          </View>

          {verificationMethod === 'INSTITUTIONAL_EMAIL' ? (
            <TextField
              label="College Email (.edu / .ac.in / .edu.in)"
              value={collegeEmail}
              onChangeText={setCollegeEmail}
              autoCapitalize="none"
            />
          ) : (
            <View style={{ marginBottom: 12 }}>
              <OutlineButton
                title={leaseAsset ? `Selected: ${leaseAsset.name}` : 'Upload Past Lease PDF / Photo'}
                icon="cloud-upload-outline"
                onPress={handlePickLease}
              />
            </View>
          )}

          <TextField label="Stay Duration" value={stayDuration} onChangeText={setStayDuration} />

          <StarRatingPicker label="Overall stay" value={overallRating} onChange={setOverallRating} />
          <StarRatingPicker label="Cleanliness" value={cleanlinessRating} onChange={setCleanlinessRating} />
          <StarRatingPicker label="Safety and security" value={safetyRating} onChange={setSafetyRating} />
          <StarRatingPicker
            label="Landlord responsiveness"
            value={landlordRating}
            onChange={setLandlordRating}
          />

          <TextField
            label="Your Experience *"
            placeholder="Share honest details about safety, water, deposit terms, and maintenance..."
            value={reviewComment}
            onChangeText={setReviewComment}
            multiline
            numberOfLines={4}
            containerStyle={{ marginTop: 10 }}
          />
          <PrimaryButton
            title="Submit Verified Review"
            onPress={handleSubmitReview}
            loading={submittingReview}
          />
        </ScrollView>
      </Modal>

      {/* Hygiene Poll Modal */}
      <Modal visible={showPollModal} animationType="slide" onRequestClose={() => setShowPollModal(false)}>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Weekly Student Hygiene Poll</Text>
            <TouchableOpacity onPress={() => setShowPollModal(false)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <StarRatingPicker label="Shared spaces cleanliness" value={pollClean} onChange={setPollClean} />
          <StarRatingPicker label="Drinking water & RO quality" value={pollWater} onChange={setPollWater} />
          <StarRatingPicker label="Kitchen & food hygiene" value={pollKitchen} onChange={setPollKitchen} />
          <StarRatingPicker label="Waste disposal" value={pollWaste} onChange={setPollWaste} />

          <Text style={[styles.inputLbl, { marginTop: 12 }]}>Overall shared space condition:</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <TouchableOpacity
              style={[styles.methodChip, pollOverallClean && styles.methodChipActive]}
              onPress={() => setPollOverallClean(true)}
            >
              <Text style={styles.methodText}>Clean / Very Clean</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.methodChip, !pollOverallClean && styles.methodChipActive]}
              onPress={() => setPollOverallClean(false)}
            >
              <Text style={styles.methodText}>Needs Attention</Text>
            </TouchableOpacity>
          </View>

          <TextField
            label="Optional Notes"
            value={pollComment}
            onChangeText={setPollComment}
            placeholder="Any sanitation issues this week?"
          />
          <PrimaryButton title="Submit Weekly Vote" onPress={handleSubmitPoll} loading={submittingPoll} />
        </ScrollView>
      </Modal>

      {/* Complaint Modal */}
      <Modal visible={showComplaintModal} animationType="slide" onRequestClose={() => setShowComplaintModal(false)}>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Report Safety / Housing Issue</Text>
            <TouchableOpacity onPress={() => setShowComplaintModal(false)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <Text style={styles.inputLbl}>Category</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {[
              'FIRE_HAZARD',
              'STRUCTURAL_CRACK',
              'ILLEGAL_BASEMENT_WORK',
              'DEPOSIT_DISPUTE',
              'HYGIENE_SANITATION',
              'HARASSMENT_RETALIATION',
            ].map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[styles.smallChip, compCategory === cat && styles.smallChipActive]}
                onPress={() => setCompCategory(cat)}
              >
                <Text style={[styles.smallChipText, compCategory === cat && { color: '#FFFFFF' }]}>
                  {cat.replace(/_/g, ' ')}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLbl}>Severity</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
            {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((sev) => (
              <TouchableOpacity
                key={sev}
                style={[styles.smallChip, compSeverity === sev && styles.smallChipActive]}
                onPress={() => setCompSeverity(sev)}
              >
                <Text style={[styles.smallChipText, compSeverity === sev && { color: '#FFFFFF' }]}>
                  {sev}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextField
            label="Issue Title *"
            value={compTitle}
            onChangeText={setCompTitle}
            placeholder="e.g. Blocked fire exit on 2nd floor"
          />
          <TextField
            label="Detailed Description *"
            value={compDesc}
            onChangeText={setCompDesc}
            placeholder="Describe location, hazard details, and urgency..."
            multiline
            numberOfLines={4}
          />
          <PrimaryButton
            title="Submit Complaint to Landlord & Union"
            onPress={handleSubmitComplaint}
            loading={submittingComp}
            danger
          />
        </ScrollView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  callBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  callBtnText: { fontSize: 12, fontWeight: '700', color: colors.forest },
  reportBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reportBtnText: { fontSize: 12, fontWeight: '700', color: colors.danger },
  container: { padding: spacing.md, paddingBottom: 40 },
  galleryHero: { position: 'relative', height: 190, backgroundColor: colors.forestSoft },
  galleryImg: { width: '100%', height: '100%' },
  galleryTag: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: 'rgba(22, 32, 27, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  galleryTagText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  thumbStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
  },
  thumbBtn: {
    flex: 1,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    overflow: 'hidden',
    alignItems: 'center',
    paddingBottom: 4,
  },
  thumbBtnActive: { borderColor: colors.forest, backgroundColor: colors.forestSoft },
  thumbImg: { width: '100%', height: 42 },
  thumbLbl: { fontSize: 10, fontWeight: '700', color: colors.muted, marginTop: 3 },
  area: { fontSize: 12, fontWeight: '600', color: colors.muted },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink, marginTop: 2 },
  address: { fontSize: 13, color: colors.muted, marginTop: 4 },
  ecoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.verifiedBg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  ecoPillText: { fontSize: 11, fontWeight: '700', color: colors.verified },
  innerTabs: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  innerTab: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 8 },
  innerTabActive: { backgroundColor: colors.forest },
  innerTabText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  innerTabTextActive: { color: '#FFFFFF' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionH: { fontSize: 15, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  bigScore: { fontSize: 20, fontWeight: '800', color: colors.forest },
  mutedText: { fontSize: 12, color: colors.muted, lineHeight: 18 },
  criteriaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  criteriaLabel: { flex: 1, fontSize: 13, color: colors.ink },
  criteriaPts: { fontSize: 12, fontWeight: '700', color: colors.forest },
  docItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  docTitle: { fontSize: 14, fontWeight: '700', color: colors.ink, flex: 1, marginRight: 8 },
  docMeta: { fontSize: 12, color: colors.muted, marginTop: 3 },
  aiFlagBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
    padding: 8,
    marginTop: 6,
  },
  aiFlagTitle: { fontSize: 11, fontWeight: '700', color: colors.danger },
  aiFlagItem: { fontSize: 11, color: colors.danger, marginTop: 2 },
  verifierNote: { fontSize: 12, color: colors.forest, fontWeight: '600', marginTop: 4 },
  previewLink: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  previewLinkText: { fontSize: 12, fontWeight: '700', color: colors.forest },
  leaseHeading: { fontSize: 20, fontWeight: '800', color: colors.ink, marginBottom: 10 },
  rentHighlight: {
    backgroundColor: colors.forest,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: 10,
  },
  rentLabel: { fontSize: 12, color: '#D3E7DC' },
  rentAmount: { fontSize: 28, fontWeight: '800', color: '#FFFFFF', marginVertical: 2 },
  termRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  termKey: { fontSize: 13, color: colors.muted },
  termVal: { fontSize: 13, fontWeight: '700', color: colors.ink },
  ratingBox: { alignItems: 'flex-end' },
  ratingBig: { fontSize: 26, fontWeight: '800', color: colors.ink },
  verifiedStayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.verifiedBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  verifiedStayText: { fontSize: 11, fontWeight: '700', color: colors.verified },
  starsLine: { fontSize: 12, color: colors.forest, fontWeight: '700', marginTop: 5 },
  reviewBody: { fontSize: 13, color: colors.ink, marginTop: 6, lineHeight: 19 },
  helpfulBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  helpfulText: { fontSize: 12, fontWeight: '700', color: colors.forest },
  reportSmall: { fontSize: 11, color: colors.danger, fontWeight: '600' },
  ecoBanner: {
    backgroundColor: colors.forest,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  ecoBannerTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  ecoBannerSub: { fontSize: 11, color: '#D3E7DC', marginTop: 4 },
  pollStatRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 8 },
  pollPct: { fontSize: 28, fontWeight: '800', color: colors.forest },
  barTrack: {
    height: 8,
    backgroundColor: colors.forestSoft,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 8,
  },
  barFill: { height: 8, backgroundColor: colors.forest },
  modalBody: { padding: spacing.lg, backgroundColor: colors.sageBg, flexGrow: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  methodChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  methodChipActive: { borderColor: colors.forest, backgroundColor: colors.forestSoft },
  methodText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  inputLbl: { fontSize: 12, fontWeight: '700', color: colors.ink, marginBottom: 6 },
  smallChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#FFFFFF',
  },
  smallChipActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  smallChipText: { fontSize: 11, fontWeight: '700', color: colors.ink },
});
