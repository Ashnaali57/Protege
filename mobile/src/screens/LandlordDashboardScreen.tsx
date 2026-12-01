import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { apiRequest, appendPickedFile } from '../api/client';
import { getPgCoverImage } from '../assets/media';
import { PgListing } from '../types';
import { colors, radius, spacing } from '../theme/tokens';
import {
  Banner,
  Card,
  EmptyState,
  OutlineButton,
  PrimaryButton,
  SafetyBadge,
  StatusPill,
  TextField,
} from '../components/UI';

const DOC_TYPES = [
  { key: 'FIRE_NOC', label: 'Fire NOC (DFS)' },
  { key: 'STRUCTURAL_STABILITY', label: 'Structural Stability' },
  { key: 'SANCTIONED_BUILDING_PLAN', label: 'Sanctioned Building Plan' },
  { key: 'ELECTRICITY_CONNECTION', label: 'Electricity Proof' },
  { key: 'WATER_SUPPLY_DOC', label: 'Water Supply Doc' },
];

export const LandlordDashboardScreen: React.FC<{ onOpenPg: (pgId: string) => void }> = ({
  onOpenPg,
}) => {
  const [pgs, setPgs] = useState<PgListing[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create PG modal
  const [showCreatePg, setShowCreatePg] = useState(false);
  const [pgName, setPgName] = useState('');
  const [pgArea, setPgArea] = useState('Satya Niketan');
  const [pgAddress, setPgAddress] = useState('');
  const [pgDesc, setPgDesc] = useState('');
  const [rentMin, setRentMin] = useState('11000');
  const [rentMax, setRentMax] = useState('14000');
  const [depositAmt, setDepositAmt] = useState('22000');
  const [exits, setExits] = useState('2');
  const [savingPg, setSavingPg] = useState(false);

  // Upload Safety Document modal
  const [uploadPgId, setUploadPgId] = useState<string | null>(null);
  const [docType, setDocType] = useState('FIRE_NOC');
  const [docTitle, setDocTitle] = useState('Delhi Fire Services NOC');
  const [docIssuer, setDocIssuer] = useState('Delhi Fire Services (DFS)');
  const [docRef, setDocRef] = useState('DFS-SN-2026-');
  const [docExpiry, setDocExpiry] = useState('2027-11-30');
  const [pickedDoc, setPickedDoc] = useState<any>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Upload Eco / Utility modal
  const [ecoPgId, setEcoPgId] = useState<string | null>(null);
  const [ecoType, setEcoType] = useState<'WATER_BILL' | 'ELECTRICITY_BILL' | 'ECO_WALKTHROUGH_VIDEO'>('WATER_BILL');
  const [ecoProvider, setEcoProvider] = useState('Delhi Jal Board');
  const [ecoMonth, setEcoMonth] = useState('2026-11');
  const [ecoAmount, setEcoAmount] = useState('1800');
  const [pickedEco, setPickedEco] = useState<any>(null);
  const [uploadingEco, setUploadingEco] = useState(false);

  // Complaint responses
  const [replyById, setReplyById] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [pgRes, compRes] = await Promise.all([
        apiRequest<{ listings: PgListing[] }>('/api/pgs/mine/list'),
        apiRequest<{ complaints: any[] }>('/api/complaints'),
      ]);
      setPgs(pgRes.listings);
      setComplaints(compRes.complaints);
    } catch (e: any) {
      setError(e.message || 'Failed to load landlord dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreatePg = async () => {
    if (pgName.trim().length < 2 || pgAddress.trim().length < 5 || pgDesc.trim().length < 10) {
      setError('Please fill PG name, address, and description (min 10 chars).');
      return;
    }
    setSavingPg(true);
    setError(null);
    try {
      await apiRequest('/api/pgs', {
        method: 'POST',
        body: {
          name: pgName.trim(),
          area: pgArea.trim(),
          address: pgAddress.trim(),
          description: pgDesc.trim(),
          monthlyRentMin: Number(rentMin) || 10000,
          monthlyRentMax: Number(rentMax) || 14000,
          securityDeposit: Number(depositAmt) || 20000,
          emergencyExitCount: Number(exits) || 1,
        },
      });
      setShowCreatePg(false);
      setPgName('');
      setPgAddress('');
      setPgDesc('');
      setNotice('PG listing created as UNVERIFIED. Upload safety clearances below to request verification.');
      await loadData();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingPg(false);
    }
  };

  const handlePickDoc = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    if (!res.canceled && res.assets?.[0]) {
      setPickedDoc(res.assets[0]);
    }
  };

  const handleUploadDoc = async () => {
    if (!uploadPgId || !pickedDoc) {
      setError('Please pick a PDF or image file first.');
      return;
    }
    setUploadingDoc(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('pgId', uploadPgId);
      form.append('docType', docType);
      form.append('title', docTitle.trim());
      form.append('issuerName', docIssuer.trim());
      form.append('referenceNumber', docRef.trim());
      if (docExpiry.trim()) form.append('expiresAt', docExpiry.trim());
      await appendPickedFile(form, 'file', pickedDoc);

      const res = await apiRequest<{ aiPrecheck: { aiFlagged: boolean; aiSummary: string } }>(
        '/api/documents/upload',
        { method: 'POST', body: form, isFormData: true }
      );
      setUploadPgId(null);
      setPickedDoc(null);
      setNotice(`Uploaded! ${res.aiPrecheck.aiSummary}`);
      await loadData();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploadingDoc(false);
    }
  };

  const handlePickEco = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*', 'video/*'],
      copyToCacheDirectory: true,
    });
    if (!res.canceled && res.assets?.[0]) {
      setPickedEco(res.assets[0]);
    }
  };

  const handleUploadEco = async () => {
    if (!ecoPgId || !pickedEco) {
      setError('Please select a utility bill PDF/image or walkthrough video.');
      return;
    }
    setUploadingEco(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('pgId', ecoPgId);
      form.append('recordType', ecoType);
      form.append('billingMonth', ecoMonth.trim());
      form.append('providerName', ecoProvider.trim());
      if (ecoAmount.trim()) form.append('amountInr', ecoAmount.trim());
      await appendPickedFile(form, 'file', pickedEco);

      await apiRequest('/api/eco/utilities', {
        method: 'POST',
        body: form,
        isFormData: true,
      });
      setEcoPgId(null);
      setPickedEco(null);
      setNotice('Sustainability record submitted for verification.');
      await loadData();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploadingEco(false);
    }
  };

  const handleReplyComplaint = async (complaintId: string, status: 'IN_PROGRESS' | 'RESOLVED') => {
    const text = (replyById[complaintId] || '').trim();
    if (text.length < 4) {
      setError('Please enter a response (min 4 characters).');
      return;
    }
    try {
      await apiRequest(`/api/complaints/${complaintId}/respond`, {
        method: 'POST',
        body: { landlordResponse: text, status },
      });
      setNotice(`Complaint updated to ${status}.`);
      await loadData();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const verifiedPgs = pgs.filter((p) => p.verificationStatus === 'VERIFIED').length;
  const pendingDocs = pgs.reduce(
    (sum, p) =>
      sum + (p.safetyDocuments || []).filter((d) => ['PENDING', 'UNDER_REVIEW'].includes(d.status)).length,
    0
  );

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadData();
          }}
        />
      }
    >
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Landlord Compliance Portal</Text>
        <Text style={styles.heroSub}>
          Honest landlords prove safety upfront. Upload clearances, respond to tenant complaints, and track sustainability.
        </Text>
        <PrimaryButton
          title="+ Create New PG Listing"
          onPress={() => setShowCreatePg(true)}
          style={{ marginTop: 12, backgroundColor: '#FFFFFF' }}
        />
      </View>

      <View style={styles.kpiRow}>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiNum}>{pgs.length}</Text>
          <Text style={styles.kpiLbl}>My PGs</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiNum}>{verifiedPgs}</Text>
          <Text style={styles.kpiLbl}>Verified</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiNum}>{pendingDocs}</Text>
          <Text style={styles.kpiLbl}>Pending Docs</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiNum}>{complaints.filter((c) => c.status !== 'RESOLVED').length}</Text>
          <Text style={styles.kpiLbl}>Open Issues</Text>
        </View>
      </View>

      {notice ? <Banner type="success" text={notice} /> : null}
      {error ? <Banner type="error" text={error} /> : null}

      {loading ? (
        <ActivityIndicator size="large" color={colors.forest} style={{ marginTop: 24 }} />
      ) : pgs.length === 0 ? (
        <EmptyState
          title="No PG listings created yet"
          subtitle="Tap 'Create New PG Listing' above to onboard your Satya Niketan or Delhi PG."
        />
      ) : (
        pgs.map((pg) => (
          <Card key={pg.id}>
            <Image
              source={getPgCoverImage(pg)}
              style={{ width: '100%', height: 115, borderRadius: radius.sm, marginBottom: 10 }}
              resizeMode="cover"
            />
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.meta}>{pg.area}</Text>
                <Text style={styles.pgName}>{pg.name}</Text>
              </View>
              <SafetyBadge status={pg.verificationStatus} score={pg.safetyScore} />
            </View>

            <Text style={[styles.meta, { marginTop: 6 }]}>
              Rent: ₹{pg.monthlyRentMin.toLocaleString()} · Deposit: ₹{pg.securityDeposit.toLocaleString()} · Eco: {pg.ecoScore}/100
            </Text>

            <View style={{ marginTop: 10, gap: 6 }}>
              {(pg.safetyDocuments || []).map((d) => (
                <View key={d.id} style={styles.docLine}>
                  <Text style={styles.docTitle} numberOfLines={1}>
                    {d.title} {d.aiFlagged ? '⚠️ AI Flagged' : ''}
                  </Text>
                  <StatusPill status={d.status} />
                </View>
              ))}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <OutlineButton
                title="Upload Safety Doc"
                icon="document-attach-outline"
                onPress={() => setUploadPgId(pg.id)}
                style={{ flex: 1 }}
              />
              <OutlineButton
                title="Upload Utility / Video"
                icon="leaf-outline"
                onPress={() => setEcoPgId(pg.id)}
                style={{ flex: 1 }}
              />
              <OutlineButton
                title="Inspect Public View"
                icon="eye-outline"
                onPress={() => onOpenPg(pg.id)}
                style={{ width: '100%' }}
              />
            </View>
          </Card>
        ))
      )}

      {/* Tenant Complaints */}
      <Text style={styles.sectionH}>Tenant Complaints & Maintenance</Text>
      {complaints.length === 0 ? (
        <EmptyState title="No active complaints" subtitle="All tenant issues are clear." />
      ) : (
        complaints.map((c) => (
          <Card key={c.id}>
            <View style={styles.rowBetween}>
              <Text style={styles.pgName}>{c.title}</Text>
              <StatusPill status={c.status} />
            </View>
            <Text style={styles.meta}>
              {c.pg?.name} · {c.category.replace(/_/g, ' ')} · Severity: {c.severity}
            </Text>
            <Text style={styles.body}>{c.description}</Text>
            {c.landlordResponse ? (
              <Text style={styles.replySaved}>Your reply: {c.landlordResponse}</Text>
            ) : null}
            {c.status !== 'RESOLVED' && c.status !== 'CLOSED' ? (
              <View style={{ marginTop: 10 }}>
                <TextField
                  label="Response to Student"
                  value={replyById[c.id] || ''}
                  onChangeText={(v) => setReplyById((p) => ({ ...p, [c.id]: v }))}
                  placeholder="Describe repair or action taken..."
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <OutlineButton
                    title="Mark In Progress"
                    onPress={() => handleReplyComplaint(c.id, 'IN_PROGRESS')}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Mark Resolved"
                    onPress={() => handleReplyComplaint(c.id, 'RESOLVED')}
                    style={{ flex: 1, paddingVertical: 10 }}
                  />
                </View>
              </View>
            ) : null}
          </Card>
        ))
      )}

      {/* Create PG Modal */}
      <Modal visible={showCreatePg} animationType="slide" onRequestClose={() => setShowCreatePg(false)}>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Create PG Listing</Text>
            <TouchableOpacity onPress={() => setShowCreatePg(false)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <TextField label="PG Name *" value={pgName} onChangeText={setPgName} placeholder="South Campus Safe Homes" />
          <TextField label="Area / Locality *" value={pgArea} onChangeText={setPgArea} placeholder="Satya Niketan" />
          <TextField label="Full Address *" value={pgAddress} onChangeText={setPgAddress} placeholder="Plot 12, Gali 3, Satya Niketan" />
          <TextField
            label="Description *"
            value={pgDesc}
            onChangeText={setPgDesc}
            multiline
            numberOfLines={3}
            placeholder="Ventilation, fire exits, meal quality, rules..."
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextField label="Min Rent (₹)" value={rentMin} onChangeText={setRentMin} keyboardType="numeric" containerStyle={{ flex: 1 }} />
            <TextField label="Max Rent (₹)" value={rentMax} onChangeText={setRentMax} keyboardType="numeric" containerStyle={{ flex: 1 }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextField label="Security Deposit (₹)" value={depositAmt} onChangeText={setDepositAmt} keyboardType="numeric" containerStyle={{ flex: 1 }} />
            <TextField label="Emergency Exits" value={exits} onChangeText={setExits} keyboardType="numeric" containerStyle={{ flex: 1 }} />
          </View>
          <PrimaryButton title="Save PG Listing" onPress={handleCreatePg} loading={savingPg} />
        </ScrollView>
      </Modal>

      {/* Upload Safety Document Modal */}
      <Modal visible={Boolean(uploadPgId)} animationType="slide" onRequestClose={() => setUploadPgId(null)}>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Upload Safety Clearance</Text>
            <TouchableOpacity onPress={() => setUploadPgId(null)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.meta, { marginBottom: 10 }]}>
            Uploaded documents undergo automated CV format pre-check and require human verifier sign-off.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {DOC_TYPES.map((dt) => (
              <TouchableOpacity
                key={dt.key}
                style={[styles.chip, docType === dt.key && styles.chipActive]}
                onPress={() => {
                  setDocType(dt.key);
                  setDocTitle(dt.label);
                }}
              >
                <Text style={[styles.chipText, docType === dt.key && { color: '#FFFFFF' }]}>{dt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextField label="Document Title *" value={docTitle} onChangeText={setDocTitle} />
          <TextField label="Issuing Authority *" value={docIssuer} onChangeText={setDocIssuer} placeholder="Delhi Fire Services / MCD / BSES / DJB" />
          <TextField label="Official Reference / CA / K.No *" value={docRef} onChangeText={setDocRef} />
          <TextField label="Expiry Date (YYYY-MM-DD)" value={docExpiry} onChangeText={setDocExpiry} />
          <OutlineButton
            title={pickedDoc ? `Selected: ${pickedDoc.name}` : 'Pick Document (PDF / Image)'}
            icon="cloud-upload-outline"
            onPress={handlePickDoc}
            style={{ marginBottom: 12 }}
          />
          <PrimaryButton title="Upload & Run AI Format Check" onPress={handleUploadDoc} loading={uploadingDoc} />
        </ScrollView>
      </Modal>

      {/* Upload Utility / Eco Video Modal */}
      <Modal visible={Boolean(ecoPgId)} animationType="slide" onRequestClose={() => setEcoPgId(null)}>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Upload Sustainability Record</Text>
            <TouchableOpacity onPress={() => setEcoPgId(null)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 10 }}>
            {[
              { k: 'WATER_BILL' as const, l: 'DJB Water Bill', p: 'Delhi Jal Board' },
              { k: 'ELECTRICITY_BILL' as const, l: 'Electricity Bill', p: 'BSES Rajdhani' },
              { k: 'ECO_WALKTHROUGH_VIDEO' as const, l: 'Walkthrough Video', p: 'Walkthrough Video' },
            ].map((t) => (
              <TouchableOpacity
                key={t.k}
                style={[styles.chip, ecoType === t.k && styles.chipActive]}
                onPress={() => {
                  setEcoType(t.k);
                  setEcoProvider(t.p);
                }}
              >
                <Text style={[styles.chipText, ecoType === t.k && { color: '#FFFFFF' }]}>{t.l}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextField label="Provider / Label" value={ecoProvider} onChangeText={setEcoProvider} />
          <TextField label="Billing Month (YYYY-MM)" value={ecoMonth} onChangeText={setEcoMonth} />
          <TextField label="Bill Amount (₹)" value={ecoAmount} onChangeText={setEcoAmount} keyboardType="numeric" />
          <OutlineButton
            title={pickedEco ? `Selected: ${pickedEco.name}` : 'Pick Bill or Walkthrough Video'}
            icon="videocam-outline"
            onPress={handlePickEco}
            style={{ marginBottom: 12 }}
          />
          <PrimaryButton title="Submit Eco Record" onPress={handleUploadEco} loading={uploadingEco} />
        </ScrollView>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: spacing.md, paddingBottom: 40, backgroundColor: colors.sageBg, flexGrow: 1 },
  hero: { backgroundColor: colors.forest, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm },
  heroTitle: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 12, color: '#D3E7DC', marginTop: 4, lineHeight: 17 },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.sm },
  kpiBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  kpiNum: { fontSize: 18, fontWeight: '800', color: colors.forest },
  kpiLbl: { fontSize: 11, color: colors.muted, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pgName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 12, color: colors.muted },
  docLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  docTitle: { fontSize: 12, fontWeight: '600', color: colors.ink, flex: 1, marginRight: 8 },
  sectionH: { fontSize: 16, fontWeight: '800', color: colors.ink, marginVertical: 10 },
  body: { fontSize: 13, color: colors.ink, marginTop: 6 },
  replySaved: { fontSize: 12, color: colors.forest, fontWeight: '600', marginTop: 6 },
  modalBody: { padding: spacing.lg, backgroundColor: colors.sageBg, flexGrow: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  chipText: { fontSize: 11, fontWeight: '700', color: colors.ink },
});
