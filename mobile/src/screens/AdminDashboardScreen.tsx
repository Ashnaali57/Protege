import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest, getApiBaseUrl } from '../api/client';
import { colors, radius, spacing } from '../theme/tokens';
import {
  Banner,
  Card,
  EmptyState,
  OutlineButton,
  PrimaryButton,
  StatusPill,
  TextField,
} from '../components/UI';

type AdminTab = 'docs' | 'deposits' | 'crisis' | 'eco' | 'audit';

export const AdminDashboardScreen: React.FC<{ onOpenPg: (pgId: string) => void }> = ({
  onOpenPg,
}) => {
  const [data, setData] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [tab, setTab] = useState<AdminTab>('docs');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [dash, logs] = await Promise.all([
        apiRequest('/api/admin/dashboard'),
        apiRequest(`/api/admin/audit-logs?search=${encodeURIComponent(auditSearch)}`),
      ]);
      setData(dash);
      setAuditLogs(logs.logs || []);
    } catch (e: any) {
      setError(e.message || 'Failed to load admin console');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [auditSearch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleVerifyDoc = async (
    docId: string,
    decision: 'VERIFIED' | 'REJECTED' | 'RESUBMISSION_REQUIRED'
  ) => {
    const notes =
      (notesMap[docId] || '').trim() ||
      (decision === 'VERIFIED'
        ? 'Human verifier confirmed document format and official records.'
        : 'Flagged by AI/verifier check — please upload authentic official clearance.');
    try {
      const res = await apiRequest<{ safetyScore: { totalScore: number } }>(
        `/api/documents/${docId}/verify`,
        { method: 'POST', body: { decision, notes } }
      );
      setNotice(`Document marked ${decision}. PG Safety Score updated to ${res.safetyScore.totalScore}/100.`);
      await loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleUnionDepositDecision = async (depositId: string, decision: 'APPROVED' | 'REJECTED') => {
    const comment =
      (notesMap[depositId] || '').trim() ||
      (decision === 'APPROVED'
        ? 'DUSU Legal Cell verified exit terms and signed off release.'
        : 'Held by Union Legal Cell pending dispute resolution.');
    try {
      await apiRequest(`/api/deposits/${depositId}/approve`, {
        method: 'POST',
        body: { decision, comment },
      });
      setNotice(`Union / Legal Cell ${decision} recorded.`);
      await loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleComplaintAction = async (
    complaintId: string,
    status: 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED'
  ) => {
    const adminNotes = (notesMap[complaintId] || '').trim() || `Marked ${status} by verifier.`;
    try {
      await apiRequest(`/api/complaints/${complaintId}/admin-action`, {
        method: 'POST',
        body: {
          status,
          adminNotes,
          ...(status === 'ESCALATED' ? { escalatedTo: 'MCD / Delhi Fire Services & DU Proctor' } : {}),
        },
      });
      setNotice(`Complaint ${complaintId} marked ${status}.`);
      await loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleAckSos = async (alertId: string, status: 'ACKNOWLEDGED' | 'RESOLVED') => {
    try {
      await apiRequest(`/api/emergency/sos/${alertId}/acknowledge`, {
        method: 'POST',
        body: { status },
      });
      setNotice(`SOS Alert marked ${status}.`);
      await loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleVerifyUtility = async (utilityId: string, status: 'VERIFIED' | 'REJECTED') => {
    try {
      await apiRequest(`/api/eco/utilities/${utilityId}/verify`, {
        method: 'POST',
        body: { status, verifierNotes: notesMap[utilityId] || `Marked ${status} by verifier.` },
      });
      setNotice(`Utility record ${status}. Eco Score recalculated.`);
      await loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleModerateReview = async (
    reviewId: string,
    payload: { stayVerifiedStatus?: string; moderationStatus?: string }
  ) => {
    try {
      await apiRequest(`/api/reviews/${reviewId}/moderate`, {
        method: 'POST',
        body: payload,
      });
      setNotice('Review moderation updated.');
      await loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const openFile = async (fileUrl: string) => {
    const base = await getApiBaseUrl();
    await Linking.openURL(`${base}${fileUrl}`);
  };

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.forest} />
      </View>
    );
  }

  const stats = data?.stats || {};
  const queues = data?.queues || {};

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadAll();
          }}
        />
      }
    >
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Verifier & Legal Cell Console</Text>
        <Text style={styles.heroSub}>
          Human-in-the-loop verification: AI only flags anomalies — human verifiers make final decisions with open audit logs.
        </Text>
      </View>

      {/* Real DB Metrics */}
      <View style={styles.grid}>
        {[
          { l: 'Students', v: stats.totalStudents ?? 0 },
          { l: 'Landlords', v: stats.totalLandlords ?? 0 },
          { l: 'Verified PGs', v: `${stats.verifiedPGs ?? 0}/${stats.totalPGs ?? 0}` },
          { l: 'Pending Docs', v: stats.pendingDocumentsCount ?? 0 },
          { l: 'AI Flagged', v: stats.flaggedDocumentsCount ?? 0 },
          { l: 'Complaints', v: stats.activeComplaintsCount ?? 0 },
          { l: 'Deposits', v: stats.depositRequestsCount ?? 0 },
          { l: 'SOS Alerts', v: stats.emergencyAlertsCount ?? 0 },
        ].map((k) => (
          <View key={k.l} style={styles.kpiCard}>
            <Text style={styles.kpiVal}>{k.v}</Text>
            <Text style={styles.kpiLbl}>{k.l}</Text>
          </View>
        ))}
      </View>

      {notice ? <Banner type="success" text={notice} /> : null}
      {error ? <Banner type="error" text={error} /> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[
            { k: 'docs' as const, l: `Docs & AI (${(queues.pendingDocuments || []).length})` },
            { k: 'deposits' as const, l: `3-Party Deposits (${(queues.depositReleaseRequests || []).length})` },
            { k: 'crisis' as const, l: `Complaints & SOS (${(queues.activeComplaints || []).length})` },
            { k: 'eco' as const, l: `Eco & Reviews (${(queues.pendingUtilities || []).length + (queues.flaggedReviews || []).length})` },
            { k: 'audit' as const, l: 'Audit Logs' },
          ].map((t) => (
            <TouchableOpacity
              key={t.k}
              style={[styles.tabChip, tab === t.k && styles.tabChipActive]}
              onPress={() => setTab(t.k)}
            >
              <Text style={[styles.tabText, tab === t.k && { color: '#FFFFFF' }]}>{t.l}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {tab === 'docs' ? (
        (queues.pendingDocuments || []).length === 0 ? (
          <EmptyState title="Document queue clear" subtitle="All uploaded safety papers have been reviewed." />
        ) : (
          queues.pendingDocuments.map((doc: any) => {
            const flags = doc.aiFlagsJson ? JSON.parse(doc.aiFlagsJson) : [];
            return (
              <Card key={doc.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{doc.title}</Text>
                  <StatusPill status={doc.status} />
                </View>
                <Text style={styles.meta}>
                  {doc.pg?.name} ({doc.pg?.area}) · Ref: {doc.referenceNumber || 'N/A'}
                </Text>
                {doc.aiFlagged ? (
                  <View style={styles.aiBox}>
                    <Text style={styles.aiTitle}>AI Format Check Flag ({doc.aiRiskLevel} Risk):</Text>
                    {flags.map((f: any, i: number) => (
                      <Text key={i} style={styles.aiLine}>• {f.message}</Text>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.aiOk}>{doc.aiSummary}</Text>
                )}
                <View style={{ flexDirection: 'row', gap: 8, marginVertical: 8 }}>
                  <OutlineButton title="Preview File" onPress={() => openFile(doc.fileUrl)} style={{ flex: 1 }} />
                  <OutlineButton title="View PG" onPress={() => onOpenPg(doc.pgId)} style={{ flex: 1 }} />
                </View>
                <TextField
                  label="Human Verifier Decision Notes"
                  value={notesMap[doc.id] || ''}
                  onChangeText={(v) => setNotesMap((p) => ({ ...p, [doc.id]: v }))}
                  placeholder="Confirm registry check or explain rejection reason..."
                />
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <PrimaryButton
                    title="Approve"
                    onPress={() => handleVerifyDoc(doc.id, 'VERIFIED')}
                    style={{ flex: 1, paddingVertical: 10 }}
                  />
                  <OutlineButton
                    title="Resubmit"
                    onPress={() => handleVerifyDoc(doc.id, 'RESUBMISSION_REQUIRED')}
                    style={{ flex: 1 }}
                  />
                  <OutlineButton
                    title="Reject"
                    onPress={() => handleVerifyDoc(doc.id, 'REJECTED')}
                    style={{ flex: 1, borderColor: colors.danger }}
                    textStyle={{ color: colors.danger }}
                  />
                </View>
              </Card>
            );
          })
        )
      ) : null}

      {tab === 'deposits' ? (
        (queues.depositReleaseRequests || []).length === 0 ? (
          <EmptyState title="No pending deposit arbitrations" subtitle="All 3-party deposit requests are resolved." />
        ) : (
          queues.depositReleaseRequests.map((dep: any) => (
            <Card key={dep.id}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{dep.pg?.name} · ₹{dep.amount.toLocaleString()}</Text>
                <StatusPill status={dep.status} />
              </View>
              <Text style={styles.meta}>
                Student: {dep.student?.name} | Landlord: {dep.landlord?.name}
              </Text>
              {dep.approvals?.map((a: any) => (
                <Text key={a.id} style={styles.meta}>
                  • {a.partyRole}: {a.decision} {a.comment ? `(${a.comment})` : ''}
                </Text>
              ))}
              <TextField
                label="Union / Legal Cell Witness Note"
                value={notesMap[dep.id] || ''}
                onChangeText={(v) => setNotesMap((p) => ({ ...p, [dep.id]: v }))}
                placeholder="Neutral arbitration verification notes..."
                containerStyle={{ marginTop: 8 }}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <PrimaryButton
                  title="Sign Off Release (3rd Party)"
                  onPress={() => handleUnionDepositDecision(dep.id, 'APPROVED')}
                  style={{ flex: 1 }}
                />
                <OutlineButton
                  title="Hold / Dispute"
                  onPress={() => handleUnionDepositDecision(dep.id, 'REJECTED')}
                  style={{ borderColor: colors.danger }}
                  textStyle={{ color: colors.danger }}
                />
              </View>
            </Card>
          ))
        )
      ) : null}

      {tab === 'crisis' ? (
        <>
          <Text style={styles.sectionH}>Emergency SOS Alerts</Text>
          {(queues.emergencyAlerts || []).map((a: any) => (
            <Card key={a.id}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{a.alertType} — {a.user?.name}</Text>
                <StatusPill status={a.deliveryStatus} />
              </View>
              <Text style={styles.meta}>{a.message}</Text>
              <Text style={styles.meta}>
                Phone: {a.user?.phone || 'N/A'} · Coords: {a.latitude ? `${a.latitude.toFixed(4)}, ${a.longitude.toFixed(4)}` : 'N/A'}
              </Text>
              {a.deliveryStatus !== 'RESOLVED' ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <OutlineButton title="Acknowledge" onPress={() => handleAckSos(a.id, 'ACKNOWLEDGED')} style={{ flex: 1 }} />
                  <PrimaryButton title="Resolve SOS" onPress={() => handleAckSos(a.id, 'RESOLVED')} style={{ flex: 1, paddingVertical: 9 }} />
                </View>
              ) : null}
            </Card>
          ))}

          <Text style={styles.sectionH}>Active Housing & Safety Complaints</Text>
          {(queues.activeComplaints || []).map((c: any) => (
            <Card key={c.id}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{c.title}</Text>
                <StatusPill status={c.severity} />
              </View>
              <Text style={styles.meta}>{c.pg?.name} ({c.pg?.area}) · {c.category}</Text>
              <Text style={styles.body}>{c.description}</Text>
              <TextField
                label="Admin / Escalation Notes"
                value={notesMap[c.id] || ''}
                onChangeText={(v) => setNotesMap((p) => ({ ...p, [c.id]: v }))}
                placeholder="Action or MCD/DFS escalation details..."
                containerStyle={{ marginTop: 8 }}
              />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <OutlineButton title="Escalate MCD/DFS" onPress={() => handleComplaintAction(c.id, 'ESCALATED')} style={{ flex: 1 }} />
                <PrimaryButton title="Resolve" onPress={() => handleComplaintAction(c.id, 'RESOLVED')} style={{ flex: 1, paddingVertical: 9 }} />
              </View>
            </Card>
          ))}
        </>
      ) : null}

      {tab === 'eco' ? (
        <>
          <Text style={styles.sectionH}>Pending Sustainability Records</Text>
          {(queues.pendingUtilities || []).length === 0 ? (
            <EmptyState title="No pending utility records" subtitle="All bills and walkthrough videos reviewed." />
          ) : (
            queues.pendingUtilities.map((u: any) => (
              <Card key={u.id}>
                <Text style={styles.cardTitle}>{u.pg?.name} · {u.recordType.replace(/_/g, ' ')}</Text>
                <Text style={styles.meta}>{u.providerName} · Month: {u.billingMonth}</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <OutlineButton title="Preview" onPress={() => openFile(u.fileUrl)} style={{ flex: 1 }} />
                  <PrimaryButton title="Verify" onPress={() => handleVerifyUtility(u.id, 'VERIFIED')} style={{ flex: 1, paddingVertical: 9 }} />
                  <OutlineButton title="Reject" onPress={() => handleVerifyUtility(u.id, 'REJECTED')} style={{ flex: 1, borderColor: colors.danger }} textStyle={{ color: colors.danger }} />
                </View>
              </Card>
            ))
          )}

          <Text style={styles.sectionH}>Review Stay Proofs & Flagged Reviews</Text>
          {[...(queues.pendingReviewProofs || []), ...(queues.flaggedReviews || [])].map((r: any) => (
            <Card key={r.id}>
              <Text style={styles.cardTitle}>{r.pg?.name} · {r.student?.name}</Text>
              <Text style={styles.meta}>Method: {r.verificationMethod} · Flagged: {r.isFlagged ? 'Yes' : 'No'}</Text>
              <Text style={styles.body}>{r.comment}</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <PrimaryButton
                  title="Verify & Show"
                  onPress={() => handleModerateReview(r.id, { stayVerifiedStatus: 'VERIFIED', moderationStatus: 'VISIBLE' })}
                  style={{ flex: 1, paddingVertical: 9 }}
                />
                <OutlineButton
                  title="Remove"
                  onPress={() => handleModerateReview(r.id, { moderationStatus: 'REMOVED' })}
                  style={{ flex: 1, borderColor: colors.danger }}
                  textStyle={{ color: colors.danger }}
                />
              </View>
            </Card>
          ))}
        </>
      ) : null}

      {tab === 'audit' ? (
        <>
          <TextField
            label="Search Audit Trail"
            value={auditSearch}
            onChangeText={setAuditSearch}
            placeholder="Filter by PG, action, verifier..."
          />
          {auditLogs.map((l) => (
            <Card key={l.id}>
              <View style={styles.rowBetween}>
                <Text style={styles.auditAction}>{l.action}</Text>
                <Text style={styles.meta}>{l.actorRole}</Text>
              </View>
              <Text style={styles.body}>{l.summary}</Text>
              <Text style={styles.meta}>{new Date(l.createdAt).toLocaleString()}</Text>
            </Card>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: spacing.md, paddingBottom: 40, backgroundColor: colors.sageBg, flexGrow: 1 },
  hero: { backgroundColor: colors.forest, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm },
  heroTitle: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 12, color: '#D3E7DC', marginTop: 4, lineHeight: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm },
  kpiCard: {
    width: '23%',
    minWidth: 78,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    padding: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  kpiVal: { fontSize: 16, fontWeight: '800', color: colors.forest },
  kpiLbl: { fontSize: 10, color: colors.muted, marginTop: 2, textAlign: 'center' },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabChipActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  tabText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, flex: 1, marginRight: 8 },
  meta: { fontSize: 12, color: colors.muted, marginTop: 3 },
  body: { fontSize: 13, color: colors.ink, marginTop: 5 },
  aiBox: { backgroundColor: colors.dangerBg, borderRadius: radius.sm, padding: 8, marginTop: 6 },
  aiTitle: { fontSize: 11, fontWeight: '700', color: colors.danger },
  aiLine: { fontSize: 11, color: colors.danger, marginTop: 2 },
  aiOk: { fontSize: 11, color: colors.verified, fontWeight: '600', marginTop: 5 },
  sectionH: { fontSize: 15, fontWeight: '800', color: colors.ink, marginVertical: 8 },
  auditAction: { fontSize: 12, fontWeight: '800', color: colors.forest },
});
