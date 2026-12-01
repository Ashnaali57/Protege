import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { getPgCoverImage, sectionImages } from '../assets/media';
import { PgListing } from '../types';
import { colors, radius, spacing } from '../theme/tokens';
import { Banner, Card, EmptyState, OutlineButton, PrimaryButton, SafetyBadge } from '../components/UI';

const AREAS = ['ALL', 'Satya Niketan', 'Lajpat Nagar III', 'Mukherjee Nagar', 'Laxmi Nagar'];
const BUDGETS = [
  { key: 'ALL', label: 'Any Budget', max: null },
  { key: '10k', label: '≤ ₹10k', max: 10000 },
  { key: '13k', label: '≤ ₹13k', max: 13000 },
  { key: '16k', label: '≤ ₹16k', max: 16000 },
];
const SORTS = [
  { key: 'safety', label: 'Safety Score' },
  { key: 'rent_asc', label: 'Rent: Low-High' },
  { key: 'rating', label: 'Top Rated' },
  { key: 'eco', label: 'Eco Score' },
];
const SAVED_KEY = 'protege_saved_pg_ids';

export const StudentDiscoverScreen: React.FC<{ onOpenPg: (pgId: string) => void }> = ({
  onOpenPg,
}) => {
  const [listings, setListings] = useState<PgListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [area, setArea] = useState('ALL');
  const [maxBudget, setMaxBudget] = useState<number | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [ecoOnly, setEcoOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('safety');

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SAVED_KEY).then((raw) => {
      if (raw) setSavedIds(JSON.parse(raw));
    });
  }, []);

  const fetchPgs = useCallback(async () => {
    try {
      setError(null);
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (area !== 'ALL') params.append('area', area);
      if (maxBudget) params.append('maxRent', String(maxBudget));
      if (verifiedOnly) params.append('verifiedOnly', 'true');
      if (ecoOnly) params.append('ecoBadgeOnly', 'true');
      params.append('sortBy', sortBy);

      const res = await apiRequest<{ listings: PgListing[] }>(`/api/pgs?${params.toString()}`);
      setListings(res.listings);
    } catch (e: any) {
      setError(e.message || 'Could not load PG listings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, area, maxBudget, verifiedOnly, ecoOnly, sortBy]);

  useEffect(() => {
    fetchPgs();
  }, [fetchPgs]);

  const toggleSaved = async (id: string) => {
    const next = savedIds.includes(id) ? savedIds.filter((x) => x !== id) : [...savedIds, id];
    setSavedIds(next);
    await AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next));
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const visibleListings = savedOnly ? listings.filter((p) => savedIds.includes(p.id)) : listings;
  const comparedPgs = listings.filter((p) => compareIds.includes(p.id));

  return (
    <View style={{ flex: 1, backgroundColor: colors.sageBg }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchPgs();
            }}
          />
        }
      >
        <View style={styles.heroCard}>
          <Image source={sectionImages.hero} style={styles.heroBg} resizeMode="cover" />
          <View style={styles.heroShade}>
            <Text style={styles.heroTitle}>Discover Safer Delhi PGs</Text>
            <Text style={styles.heroSub}>
              Inspect Fire NOC, structural clearances, 3-party deposit terms & verified student reviews before paying.
            </Text>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search Satya Niketan, PG name, landmark..."
                placeholderTextColor="#8B968F"
                value={search}
                onChangeText={setSearch}
                returnKeyType="search"
                onSubmitEditing={fetchPgs}
              />
              {search ? (
                <TouchableOpacity onPress={() => setSearch('')}>
                  <Ionicons name="close-circle" size={18} color={colors.muted} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {AREAS.map((a) => (
              <TouchableOpacity
                key={a}
                style={[styles.chip, area === a && styles.chipActive]}
                onPress={() => setArea(a)}
              >
                <Text style={[styles.chipText, area === a && styles.chipTextActive]}>
                  {a === 'ALL' ? 'All Areas' : a}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {BUDGETS.map((b) => (
              <TouchableOpacity
                key={b.key}
                style={[styles.sortChip, maxBudget === b.max && styles.sortChipActive]}
                onPress={() => setMaxBudget(b.max)}
              >
                <Text style={[styles.sortText, maxBudget === b.max && styles.sortTextActive]}>
                  {b.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.toggleChip, verifiedOnly && styles.chipActive]}
            onPress={() => setVerifiedOnly((v) => !v)}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={14}
              color={verifiedOnly ? '#FFFFFF' : colors.forest}
            />
            <Text style={[styles.chipText, verifiedOnly && styles.chipTextActive]}>Verified</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.toggleChip, ecoOnly && styles.chipActive]}
            onPress={() => setEcoOnly((v) => !v)}
          >
            <Ionicons name="leaf-outline" size={14} color={ecoOnly ? '#FFFFFF' : colors.forest} />
            <Text style={[styles.chipText, ecoOnly && styles.chipTextActive]}>Eco</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.toggleChip, savedOnly && styles.chipActive]}
            onPress={() => setSavedOnly((v) => !v)}
          >
            <Ionicons
              name={savedOnly ? 'heart' : 'heart-outline'}
              size={14}
              color={savedOnly ? '#FFFFFF' : colors.forest}
            />
            <Text style={[styles.chipText, savedOnly && styles.chipTextActive]}>
              Saved ({savedIds.length})
            </Text>
          </TouchableOpacity>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {SORTS.map((s) => (
                <TouchableOpacity
                  key={s.key}
                  style={[styles.sortChip, sortBy === s.key && styles.sortChipActive]}
                  onPress={() => setSortBy(s.key)}
                >
                  <Text style={[styles.sortText, sortBy === s.key && styles.sortTextActive]}>
                    {s.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>

        {compareIds.length >= 2 ? (
          <View style={styles.compareBar}>
            <Text style={styles.compareBarText}>
              {compareIds.length} PGs selected to compare
            </Text>
            <PrimaryButton
              title="Compare Side-by-Side"
              onPress={() => setShowCompareModal(true)}
              style={{ paddingVertical: 8, paddingHorizontal: 12 }}
            />
          </View>
        ) : null}

        {error ? <Banner type="error" text={error} /> : null}

        {loading ? (
          <ActivityIndicator size="large" color={colors.forest} style={{ marginTop: 32 }} />
        ) : visibleListings.length === 0 ? (
          <EmptyState
            title="No PGs match your filters"
            subtitle="Try clearing Verified/Saved filters or adjusting budget."
            icon="home-outline"
          />
        ) : (
          visibleListings.map((pg) => {
            const docs = pg.safetyDocuments || [];
            const verifiedDocs = docs.filter((d) => d.status === 'VERIFIED').length;
            const isSelected = compareIds.includes(pg.id);
            const isSaved = savedIds.includes(pg.id);

            return (
              <Card key={pg.id} style={{ padding: 0, overflow: 'hidden' }}>
                <TouchableOpacity activeOpacity={0.9} onPress={() => onOpenPg(pg.id)}>
                  <View style={styles.coverWrap}>
                    <Image source={getPgCoverImage(pg)} style={styles.coverImg} resizeMode="cover" />
                    <View style={styles.coverTopBar}>
                      <View style={styles.scorePill}>
                        <Text style={styles.scorePillText}>Safety {pg.safetyScore}/100</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.heartBtn}
                        onPress={() => toggleSaved(pg.id)}
                      >
                        <Ionicons
                          name={isSaved ? 'heart' : 'heart-outline'}
                          size={18}
                          color={isSaved ? colors.danger : colors.ink}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>

                <View style={{ padding: spacing.md }}>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pgArea}>{pg.area} · {pg.genderPolicy}</Text>
                      <Text style={styles.pgName}>{pg.name}</Text>
                    </View>
                    <View style={styles.scoreBox}>
                      <Text style={styles.scoreNum}>{pg.safetyScore}</Text>
                      <Text style={styles.scoreDenom}>/100</Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 }}>
                    <SafetyBadge status={pg.verificationStatus} />
                    {pg.ecoBadgeEligible ? (
                      <View style={styles.ecoPill}>
                        <Ionicons name="leaf" size={12} color={colors.verified} />
                        <Text style={styles.ecoPillText}>Eco {pg.ecoScore}/100</Text>
                      </View>
                    ) : null}
                    {pg.hasBasement ? (
                      <View style={styles.warnPill}>
                        <Text style={styles.warnPillText}>Has Basement</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.pgDesc} numberOfLines={2}>
                    {pg.description}
                  </Text>

                  <View style={styles.metricsRow}>
                    <View>
                      <Text style={styles.metricLabel}>Monthly Rent</Text>
                      <Text style={styles.metricValue}>₹{pg.monthlyRentMin.toLocaleString()}</Text>
                    </View>
                    <View>
                      <Text style={styles.metricLabel}>Deposit</Text>
                      <Text style={styles.metricValue}>₹{pg.securityDeposit.toLocaleString()}</Text>
                    </View>
                    <View>
                      <Text style={styles.metricLabel}>Papers</Text>
                      <Text style={styles.metricValue}>{verifiedDocs}/5 verified</Text>
                    </View>
                    <View>
                      <Text style={styles.metricLabel}>Reviews</Text>
                      <Text style={styles.metricValue}>
                        {pg.reviewCount > 0 ? `${pg.averageRating} ★ (${pg.reviewCount})` : 'None yet'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cardActions}>
                    <OutlineButton
                      title={isSelected ? 'Selected' : 'Compare'}
                      icon={isSelected ? 'checkmark-circle' : 'git-compare-outline'}
                      onPress={() => toggleCompare(pg.id)}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      title="Inspect Records & Terms"
                      onPress={() => onOpenPg(pg.id)}
                      style={{ flex: 1.5, paddingVertical: 10 }}
                    />
                  </View>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      <Modal visible={showCompareModal} animationType="slide" onRequestClose={() => setShowCompareModal(false)}>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>PG Safety & Lease Comparison</Text>
            <TouchableOpacity onPress={() => setShowCompareModal(false)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          {comparedPgs.map((pg) => (
            <Card key={pg.id}>
              <Image source={getPgCoverImage(pg)} style={styles.compareImg} resizeMode="cover" />
              <Text style={styles.pgName}>{pg.name}</Text>
              <Text style={styles.pgArea}>{pg.area}</Text>
              <View style={{ marginVertical: 6 }}>
                <SafetyBadge status={pg.verificationStatus} score={pg.safetyScore} />
              </View>
              <Text style={styles.compareLine}>Rent: ₹{pg.monthlyRentMin.toLocaleString()} - ₹{pg.monthlyRentMax.toLocaleString()}/mo</Text>
              <Text style={styles.compareLine}>Refundable Deposit: ₹{pg.securityDeposit.toLocaleString()} ({pg.noticePeriodDays}d notice)</Text>
              <Text style={styles.compareLine}>Emergency Exits: {pg.emergencyExitCount} | Basement: {pg.hasBasement ? 'Yes' : 'No'}</Text>
              <Text style={styles.compareLine}>Eco-Health Score: {pg.ecoScore}/100 | Rating: {pg.averageRating} ★</Text>
              <OutlineButton
                title="Open Full Details"
                onPress={() => {
                  setShowCompareModal(false);
                  onOpenPg(pg.id);
                }}
                style={{ marginTop: 8 }}
              />
            </Card>
          ))}
        </ScrollView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { padding: spacing.md, paddingBottom: 40 },
  heroCard: {
    backgroundColor: colors.forest,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  heroBg: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    opacity: 0.25,
  },
  heroShade: {
    padding: spacing.md,
    backgroundColor: 'rgba(20, 56, 42, 0.72)',
  },
  heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 12, color: '#D3E7DC', marginTop: 4, lineHeight: 17 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    marginTop: 12,
    height: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
  },
  toggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.forest,
  },
  chipActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  chipText: { fontSize: 11, fontWeight: '600', color: colors.forest },
  chipTextActive: { color: '#FFFFFF' },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm },
  sortChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.forestSoft,
  },
  sortChipActive: { backgroundColor: colors.ink },
  sortText: { fontSize: 11, fontWeight: '600', color: colors.ink },
  sortTextActive: { color: '#FFFFFF' },
  compareBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.forestSoft,
    padding: 10,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.forest,
  },
  compareBarText: { fontSize: 12, fontWeight: '700', color: colors.forest },
  coverWrap: { position: 'relative', height: 155, backgroundColor: colors.forestSoft },
  coverImg: { width: '100%', height: '100%' },
  coverTopBar: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scorePill: {
    backgroundColor: 'rgba(22, 56, 43, 0.88)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  scorePillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  heartBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  pgArea: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  pgName: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 2 },
  scoreBox: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: colors.forestSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  scoreNum: { fontSize: 18, fontWeight: '800', color: colors.forest },
  scoreDenom: { fontSize: 11, color: colors.muted, fontWeight: '600' },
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
  warnPill: {
    backgroundColor: colors.pendingBg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  warnPillText: { fontSize: 11, fontWeight: '700', color: colors.pending },
  pgDesc: { fontSize: 13, color: colors.muted, lineHeight: 18, marginBottom: 10 },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    marginBottom: 10,
  },
  metricLabel: { fontSize: 11, color: colors.muted },
  metricValue: { fontSize: 13, fontWeight: '700', color: colors.ink, marginTop: 2 },
  cardActions: { flexDirection: 'row', gap: 8 },
  modalBody: { padding: spacing.lg, backgroundColor: colors.sageBg, flexGrow: 1 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  compareImg: { width: '100%', height: 110, borderRadius: radius.sm, marginBottom: 8 },
  compareLine: { fontSize: 13, color: colors.ink, marginTop: 4 },
});
