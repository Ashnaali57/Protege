import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { DepositRecord } from '../types';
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

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export const DepositDashboardScreen: React.FC = () => {
  const { user } = useAuth();
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [commentById, setCommentById] = useState<Record<string, string>>({});
  const [deductionById, setDeductionById] = useState<Record<string, string>>({});
  const [expandedTx, setExpandedTx] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'RELEASED'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDeposits = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<{ deposits: DepositRecord[] }>('/api/deposits');
      setDeposits(res.deposits);
    } catch (e: any) {
      setError(e.message || 'Failed to load deposits');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDeposits();
  }, [loadDeposits]);

  const handleRequestRelease = async (depositId: string) => {
    setBusyId(depositId);
    setError(null);
    setNotice(null);
    try {
      const deduction = Number(deductionById[depositId] || 0);
      await apiRequest(`/api/deposits/${depositId}/request-release`, {
        method: 'POST',
        body: {
          requestedDeductionAmount: Number.isNaN(deduction) ? 0 : deduction,
          deductionReason: commentById[depositId] || undefined,
          notes: commentById[depositId] || 'Move-out deposit release requested',
        },
      });
      setNotice('Deposit release requested. 3-party approval workflow started.');
      await loadDeposits();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handlePartyDecision = async (depositId: string, decision: 'APPROVED' | 'REJECTED') => {
    const comment = (commentById[depositId] || '').trim();
    if (comment.length < 2) {
      setError('Please enter a short sign-off note before approving or disputing.');
      return;
    }
    setBusyId(depositId);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ allThreeApproved: boolean }>(`/api/deposits/${depositId}/approve`, {
        method: 'POST',
        body: { decision, comment },
      });
      setNotice(
        res.allThreeApproved
          ? 'All 3 parties signed off! Deposit marked RELEASED in the audit ledger.'
          : `Your ${decision} sign-off was recorded with timestamp.`
      );
      await loadDeposits();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const toggleTimeline = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedTx((p) => ({ ...p, [id]: !p[id] }));
  };

  const myPartyRole =
    user?.role === 'ADMIN' ? 'UNION_REP' : user?.role === 'LANDLORD' ? 'LANDLORD' : 'STUDENT';

  const filtered = deposits.filter((d) => {
    if (statusFilter === 'RELEASED') return d.status === 'RELEASED';
    if (statusFilter === 'PENDING') return d.status !== 'RELEASED';
    return true;
  });

  const totalProtected = deposits.reduce((s, d) => s + d.amount, 0);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadDeposits();
          }}
        />
      }
    >
      <View style={styles.headerCard}>
        <View style={styles.heroTop}>
          <View style={styles.shieldCircle}>
            <Ionicons name="lock-closed" size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Fairness · Deposit Protection</Text>
            <Text style={styles.subtitle}>
              Release requires 3-party sign-off: Student + Landlord + Union / Legal Cell.
            </Text>
          </View>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLbl}>Total Tracked Deposits</Text>
          <Text style={styles.totalVal}>₹{totalProtected.toLocaleString()}</Text>
        </View>
      </View>

      <Banner
        type="info"
        text="Transparent Prototype Notice: PROTÉGÉ maintains a tamper-evident 3-party deposit tracking & approval ledger. Live banking escrow requires an RBI-licensed escrow partner."
      />

      <View style={styles.filterRow}>
        {(['ALL', 'PENDING', 'RELEASED'] as const).map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterChip, statusFilter === f && styles.filterChipActive]}
            onPress={() => setStatusFilter(f)}
          >
            <Text style={[styles.filterText, statusFilter === f && { color: '#FFFFFF' }]}>
              {f === 'ALL' ? `All (${deposits.length})` : f === 'PENDING' ? 'Active / Pending' : 'Released'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {notice ? <Banner type="success" text={notice} /> : null}
      {error ? <Banner type="error" text={error} /> : null}

      {loading ? (
        <ActivityIndicator size="large" color={colors.forest} style={{ marginTop: 24 }} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No deposit records in this view"
          subtitle="Open any PG listing's Lease tab and tap 'Record Lease & Track 3-Party Deposit' to start."
          icon="wallet-outline"
        />
      ) : (
        filtered.map((dep) => {
          const myApproval = dep.approvals.find((a) => a.partyRole === myPartyRole);
          const isReleased = dep.status === 'RELEASED';
          const approvedCount = dep.approvals.filter((a) => a.decision === 'APPROVED').length;
          const txOpen = Boolean(expandedTx[dep.id]);

          return (
            <Card key={dep.id}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pgName}>{dep.pg.name}</Text>
                  <Text style={styles.meta}>
                    {dep.pg.area} · Student: {dep.student.name} · Landlord: {dep.landlord.name}
                  </Text>
                </View>
                <StatusPill status={dep.status} />
              </View>

              <View style={styles.amountBox}>
                <View>
                  <Text style={styles.amountLbl}>Tracked Deposit</Text>
                  <Text style={styles.amountVal}>₹{dep.amount.toLocaleString()}</Text>
                </View>
                <View>
                  <Text style={styles.amountLbl}>Proposed Deduction</Text>
                  <Text style={styles.amountSub}>₹{(dep.requestedDeductionAmount || 0).toLocaleString()}</Text>
                </View>
                <View>
                  <Text style={styles.amountLbl}>Net Refund</Text>
                  <Text style={styles.amountVal}>
                    ₹{(dep.amount - (dep.requestedDeductionAmount || 0)).toLocaleString()}
                  </Text>
                </View>
              </View>

              {/* Visual 3-Party Progress Bar */}
              <View style={styles.progressHeader}>
                <Text style={styles.sectionH}>3-Party Release Progress</Text>
                <Text style={styles.progressCount}>{approvedCount}/3 signed</Text>
              </View>
              <View style={styles.stepTrack}>
                {['STUDENT', 'LANDLORD', 'UNION_REP'].map((roleKey) => {
                  const app = dep.approvals.find((a) => a.partyRole === roleKey);
                  const dec = app?.decision || 'PENDING';
                  return (
                    <View
                      key={roleKey}
                      style={[
                        styles.stepBar,
                        dec === 'APPROVED' && { backgroundColor: colors.verified },
                        dec === 'REJECTED' && { backgroundColor: colors.danger },
                      ]}
                    />
                  );
                })}
              </View>

              {['STUDENT', 'LANDLORD', 'UNION_REP'].map((roleKey) => {
                const app = dep.approvals.find((a) => a.partyRole === roleKey);
                const decision = app?.decision || 'PENDING';
                const label =
                  roleKey === 'STUDENT'
                    ? '1. Student'
                    : roleKey === 'LANDLORD'
                    ? '2. Landlord'
                    : '3. Union / Legal Cell';
                return (
                  <View key={roleKey} style={styles.approvalRow}>
                    <Ionicons
                      name={
                        decision === 'APPROVED'
                          ? 'checkmark-circle'
                          : decision === 'REJECTED'
                          ? 'close-circle'
                          : 'time-outline'
                      }
                      size={18}
                      color={
                        decision === 'APPROVED'
                          ? colors.verified
                          : decision === 'REJECTED'
                          ? colors.danger
                          : colors.pending
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.approvalRole}>{label}</Text>
                      {app?.comment ? <Text style={styles.approvalNote}>{app.comment}</Text> : null}
                    </View>
                    <StatusPill status={decision} />
                  </View>
                );
              })}

              {!isReleased ? (
                <View style={styles.actionBox}>
                  {dep.status === 'ACTIVE_TRACKED' || dep.status === 'RECORDED' ? (
                    <>
                      {user?.role === 'LANDLORD' ? (
                        <TextField
                          label="Optional Deduction (₹)"
                          keyboardType="numeric"
                          value={deductionById[dep.id] || ''}
                          onChangeText={(v) => setDeductionById((p) => ({ ...p, [dep.id]: v }))}
                          placeholder="0"
                        />
                      ) : null}
                      <TextField
                        label="Release Request / Inspection Note"
                        value={commentById[dep.id] || ''}
                        onChangeText={(v) => setCommentById((p) => ({ ...p, [dep.id]: v }))}
                        placeholder="Keys handed over / inspection completed"
                      />
                      <PrimaryButton
                        title="Request Deposit Release"
                        onPress={() => handleRequestRelease(dep.id)}
                        loading={busyId === dep.id}
                      />
                    </>
                  ) : (
                    <>
                      <TextField
                        label={`Your Sign-Off Comment (${myPartyRole.replace('_', ' ')})`}
                        value={commentById[dep.id] || ''}
                        onChangeText={(v) => setCommentById((p) => ({ ...p, [dep.id]: v }))}
                        placeholder="Confirm room inspection / refund clearance..."
                      />
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <PrimaryButton
                          title={myApproval?.decision === 'APPROVED' ? 'Update Approval' : 'Approve Release'}
                          onPress={() => handlePartyDecision(dep.id, 'APPROVED')}
                          loading={busyId === dep.id}
                          style={{ flex: 1 }}
                        />
                        <OutlineButton
                          title="Dispute / Hold"
                          onPress={() => handlePartyDecision(dep.id, 'REJECTED')}
                          style={{ flex: 1, borderColor: colors.danger }}
                          textStyle={{ color: colors.danger }}
                        />
                      </View>
                    </>
                  )}
                </View>
              ) : null}

              <TouchableOpacity
                style={styles.txToggle}
                onPress={() => toggleTimeline(dep.id)}
              >
                <Text style={styles.txToggleText}>
                  Auditable Transaction History ({dep.transactions.length})
                </Text>
                <Ionicons
                  name={txOpen ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.forest}
                />
              </TouchableOpacity>
              {txOpen
                ? dep.transactions.map((tx) => (
                    <View key={tx.id} style={styles.txRow}>
                      <Text style={styles.txEvent}>{tx.eventType.replace(/_/g, ' ')}</Text>
                      <Text style={styles.txNotes}>{tx.notes}</Text>
                      <Text style={styles.txTime}>{new Date(tx.createdAt).toLocaleString()}</Text>
                    </View>
                  ))
                : null}
            </Card>
          );
        })
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: spacing.md, paddingBottom: 40, backgroundColor: colors.sageBg, flexGrow: 1 },
  headerCard: {
    backgroundColor: colors.forest,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shieldCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  subtitle: { fontSize: 12, color: '#D3E7DC', marginTop: 3, lineHeight: 16 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  totalLbl: { fontSize: 12, color: '#D3E7DC', fontWeight: '600' },
  totalVal: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.sm },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  filterText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  pgName: { fontSize: 17, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  amountBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.forestSoft,
    padding: 12,
    borderRadius: radius.md,
    marginVertical: 10,
  },
  amountLbl: { fontSize: 11, color: colors.muted },
  amountVal: { fontSize: 16, fontWeight: '800', color: colors.forest, marginTop: 2 },
  amountSub: { fontSize: 15, fontWeight: '700', color: colors.ink, marginTop: 2 },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressCount: { fontSize: 12, fontWeight: '800', color: colors.forest },
  stepTrack: { flexDirection: 'row', gap: 6, marginTop: 4, marginBottom: 10 },
  stepBar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  sectionH: { fontSize: 13, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  approvalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  approvalRole: { fontSize: 13, fontWeight: '700', color: colors.ink },
  approvalNote: { fontSize: 11, color: colors.muted, marginTop: 1 },
  actionBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  txToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  txToggleText: { fontSize: 13, fontWeight: '700', color: colors.forest },
  txRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  txEvent: { fontSize: 11, fontWeight: '800', color: colors.forest },
  txNotes: { fontSize: 12, color: colors.ink, marginTop: 2 },
  txTime: { fontSize: 10, color: colors.muted, marginTop: 2 },
});
