import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutAnimation,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { apiRequest } from '../api/client';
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

const LOCAL_CONTACTS_KEY = 'protege_offline_emergency_contacts';
const OFFLINE_SOS_QUEUE_KEY = 'protege_offline_sos_queue';
const CHECKLIST_KEY = 'protege_basement_safety_checklist';

const DEFAULT_DELHI_LINES = [
  { id: 'del-police', label: 'Delhi Police', number: '112', color: '#1D4ED8', icon: 'shield-outline' as const },
  { id: 'del-ambulance', label: 'Ambulance / CATS', number: '102', color: '#B42318', icon: 'medkit-outline' as const },
  { id: 'del-fire', label: 'Delhi Fire Services', number: '101', color: '#D97706', icon: 'flame-outline' as const },
  { id: 'del-women', label: "Women's Helpline", number: '1091', color: '#7C3AED', icon: 'people-outline' as const },
];

const READINESS_ITEMS = [
  { id: 'exits', label: 'Verified two unobstructed emergency exit paths from my floor' },
  { id: 'extinguisher', label: 'Located nearest fire extinguisher & main power shutoff' },
  { id: 'contacts', label: 'Saved parent & local peer contacts offline on this phone' },
  { id: 'basement', label: 'Checked corridor lighting & basement ventilation safety' },
];

export const EmergencyCareScreen: React.FC = () => {
  const [contacts, setContacts] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [queuedSos, setQueuedSos] = useState<any[]>([]);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showAddContact, setShowAddContact] = useState(false);
  const [cName, setCName] = useState('');
  const [cRelation, setCRelation] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  const [alertType, setAlertType] = useState('SOS_TRAPPED');
  const [sosMessage, setSosMessage] = useState('Need immediate assistance at PG location');
  const [shareLocation, setShareLocation] = useState(true);
  const [lastCoords, setLastCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [sendingSos, setSendingSos] = useState(false);
  const [showHistory, setShowHistory] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [localQueued, savedCheck] = await Promise.all([
        AsyncStorage.getItem(OFFLINE_SOS_QUEUE_KEY),
        AsyncStorage.getItem(CHECKLIST_KEY),
      ]);
      if (localQueued) setQueuedSos(JSON.parse(localQueued));
      if (savedCheck) setChecklist(JSON.parse(savedCheck));

      const res = await apiRequest<{ contacts: any[]; alerts: any[] }>('/api/emergency');
      setContacts(res.contacts);
      setAlerts(res.alerts);
      await AsyncStorage.setItem(LOCAL_CONTACTS_KEY, JSON.stringify(res.contacts));
    } catch {
      const cached = await AsyncStorage.getItem(LOCAL_CONTACTS_KEY);
      if (cached) setContacts(JSON.parse(cached));
      setError('Server unreachable — showing emergency contacts cached on this device.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDial = (phone: string) => {
    Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`);
  };

  const toggleChecklistItem = async (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = { ...checklist, [id]: !checklist[id] };
    setChecklist(next);
    await AsyncStorage.setItem(CHECKLIST_KEY, JSON.stringify(next));
  };

  const handleFetchCoordsPreview = async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setError('Location permission denied — SOS will still dispatch without GPS coordinates.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLastCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setNotice(
        `GPS locked: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
      );
    } catch {
      setError('Could not read device GPS right now.');
    }
  };

  const handleAddContact = async () => {
    if (cName.trim().length < 2 || cPhone.trim().length < 8) {
      setError('Please enter contact name and valid phone number.');
      return;
    }
    setSavingContact(true);
    setError(null);
    try {
      const res = await apiRequest<{ contact: any }>('/api/emergency/contacts', {
        method: 'POST',
        body: {
          name: cName.trim(),
          relation: cRelation.trim() || 'Trusted Contact',
          phone: cPhone.trim(),
          isTrustedPeer: true,
        },
      });
      const updated = [...contacts, res.contact];
      setContacts(updated);
      await AsyncStorage.setItem(LOCAL_CONTACTS_KEY, JSON.stringify(updated));
      setShowAddContact(false);
      setCName('');
      setCRelation('');
      setCPhone('');
      setNotice('Trusted contact saved on server & cached locally for offline basement access.');
    } catch {
      const offlineItem = {
        id: `local_${Date.now()}`,
        name: cName.trim(),
        relation: cRelation.trim() || 'Trusted Contact',
        phone: cPhone.trim(),
        localOnly: true,
      };
      const updated = [...contacts, offlineItem];
      setContacts(updated);
      await AsyncStorage.setItem(LOCAL_CONTACTS_KEY, JSON.stringify(updated));
      setShowAddContact(false);
      setNotice('Saved offline on this device.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleDeleteContact = async (id: string) => {
    try {
      if (!id.startsWith('local_')) {
        await apiRequest(`/api/emergency/contacts/${id}`, { method: 'DELETE' });
      }
      const updated = contacts.filter((c) => c.id !== id);
      setContacts(updated);
      await AsyncStorage.setItem(LOCAL_CONTACTS_KEY, JSON.stringify(updated));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleTriggerSos = async () => {
    setSendingSos(true);
    setError(null);
    setNotice(null);

    let latitude: number | null = lastCoords?.lat ?? null;
    let longitude: number | null = lastCoords?.lng ?? null;

    if (shareLocation && latitude === null) {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
          setLastCoords({ lat: latitude, lng: longitude });
        }
      } catch {
        // Proceed without coordinates
      }
    }

    const payload = {
      alertType,
      message: sosMessage.trim() || 'Emergency SOS triggered',
      latitude,
      longitude,
      connectivityMode: 'ONLINE_SERVER',
    };

    try {
      const res = await apiRequest<{ alert: any; confirmed: boolean; smsPushNote: string }>(
        '/api/emergency/sos',
        { method: 'POST', body: payload }
      );
      if (res.confirmed) {
        setNotice(`SOS Confirmed Delivered to PROTÉGÉ Server! ${res.smsPushNote}`);
        await loadData();
      }
    } catch {
      const offlineAlert = {
        ...payload,
        id: `offline_${Date.now()}`,
        connectivityMode: 'OFFLINE_QUEUED',
        deliveryStatus: 'QUEUED_OFFLINE',
        createdAt: new Date().toISOString(),
      };
      const nextQueue = [offlineAlert, ...queuedSos];
      setQueuedSos(nextQueue);
      await AsyncStorage.setItem(OFFLINE_SOS_QUEUE_KEY, JSON.stringify(nextQueue));
      setError(
        'No server connection! Alert NOT delivered yet — queued locally on device. Tap "Retry Queued Offline Alerts" once signal returns or dial 112/101 directly.'
      );
    } finally {
      setSendingSos(false);
    }
  };

  const handleSyncOfflineQueue = async () => {
    if (queuedSos.length === 0) return;
    setError(null);
    const remaining: any[] = [];
    let syncedCount = 0;
    for (const item of queuedSos) {
      try {
        await apiRequest('/api/emergency/sos', {
          method: 'POST',
          body: {
            alertType: item.alertType,
            message: item.message,
            latitude: item.latitude,
            longitude: item.longitude,
            connectivityMode: 'OFFLINE_QUEUED',
          },
        });
        syncedCount++;
      } catch {
        remaining.push(item);
      }
    }
    setQueuedSos(remaining);
    await AsyncStorage.setItem(OFFLINE_SOS_QUEUE_KEY, JSON.stringify(remaining));
    if (syncedCount > 0) {
      setNotice(`Synced ${syncedCount} queued offline SOS alert(s) to server.`);
      await loadData();
    } else {
      setError('Still offline — could not deliver queued alerts.');
    }
  };

  const checkedCount = READINESS_ITEMS.filter((r) => checklist[r.id]).length;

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
      <View style={styles.sosHero}>
        <View style={styles.heroIconWrap}>
          <Ionicons name="pulse" size={26} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sosTitle}>Care · Crisis Alert Layer</Text>
          <Text style={styles.sosSub}>
            Offline-cached helplines & SOS dispatch. Delivery is confirmed only upon server receipt.
          </Text>
        </View>
      </View>

      {/* Quick-Dial Visual Grid */}
      <View style={styles.dialGrid}>
        {DEFAULT_DELHI_LINES.map((line) => (
          <TouchableOpacity
            key={line.id}
            style={styles.dialTile}
            onPress={() => handleDial(line.number)}
            activeOpacity={0.8}
          >
            <View style={[styles.dialIcon, { backgroundColor: `${line.color}18` }]}>
              <Ionicons name={line.icon} size={20} color={line.color} />
            </View>
            <Text style={styles.dialNumber}>{line.number}</Text>
            <Text style={styles.dialLabel} numberOfLines={1}>{line.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Banner
        type="warning"
        text={`BLE Mesh Note (${Platform.OS}): Zero-signal multi-hop BLE relay requires native Bluetooth peripheral/central builds on physical devices. Offline contact caching & queued-SOS retry are active here.`}
      />

      {notice ? <Banner type="success" text={notice} /> : null}
      {error ? <Banner type="error" text={error} /> : null}

      {/* SOS Trigger Card */}
      <Card style={{ borderColor: colors.danger, borderWidth: 1.5 }}>
        <Text style={styles.sectionH}>Emergency SOS Dispatch</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 }}>
          {[
            { k: 'SOS_TRAPPED', lbl: 'Trapped' },
            { k: 'FIRE_SMOKE', lbl: 'Fire / Smoke' },
            { k: 'STRUCTURAL_DANGER', lbl: 'Cracks / Collapse' },
            { k: 'MEDICAL', lbl: 'Medical' },
            { k: 'HARASSMENT', lbl: 'Safety Threat' },
          ].map((item) => (
            <TouchableOpacity
              key={item.k}
              style={[styles.typeChip, alertType === item.k && styles.typeChipActive]}
              onPress={() => setAlertType(item.k)}
            >
              <Text style={[styles.typeChipText, alertType === item.k && { color: '#FFFFFF' }]}>
                {item.lbl}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextField label="Emergency Message" value={sosMessage} onChangeText={setSosMessage} />

        <View style={styles.locRow}>
          <TouchableOpacity
            style={styles.locToggle}
            onPress={() => setShareLocation((v) => !v)}
          >
            <Ionicons
              name={shareLocation ? 'checkbox' : 'square-outline'}
              size={18}
              color={colors.forest}
            />
            <Text style={styles.locText}>Attach GPS coordinates</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleFetchCoordsPreview}>
            <Text style={styles.addLink}>Test GPS</Text>
          </TouchableOpacity>
        </View>

        {lastCoords ? (
          <Text style={styles.coordsBadge}>
            Locked GPS: {lastCoords.lat.toFixed(5)}, {lastCoords.lng.toFixed(5)}
          </Text>
        ) : null}

        <PrimaryButton
          title="SEND EMERGENCY SOS ALERT"
          onPress={handleTriggerSos}
          loading={sendingSos}
          danger
        />

        {queuedSos.length > 0 ? (
          <OutlineButton
            title={`Retry ${queuedSos.length} Queued Offline Alert(s)`}
            icon="sync-outline"
            onPress={handleSyncOfflineQueue}
            style={{ marginTop: 8 }}
          />
        ) : null}
      </Card>

      {/* Interactive Crisis Readiness Checklist */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionH}>PG Crisis Readiness Checklist</Text>
          <Text style={styles.readyPct}>
            {checkedCount}/{READINESS_ITEMS.length}
          </Text>
        </View>
        {READINESS_ITEMS.map((item) => {
          const done = Boolean(checklist[item.id]);
          return (
            <TouchableOpacity
              key={item.id}
              style={styles.checkRow}
              onPress={() => toggleChecklistItem(item.id)}
            >
              <Ionicons
                name={done ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={done ? colors.verified : colors.muted}
              />
              <Text style={[styles.checkText, done && styles.checkTextDone]}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </Card>

      {/* Trusted Contacts */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionH}>Your trusted contacts (offline cached)</Text>
          <TouchableOpacity onPress={() => setShowAddContact(true)}>
            <Text style={styles.addLink}>+ Add contact</Text>
          </TouchableOpacity>
        </View>
        {contacts.length === 0 ? (
          <EmptyState
            title="No trusted contacts saved"
            subtitle="Add family or trusted peers for offline one-tap calling."
            icon="people-outline"
          />
        ) : (
          contacts.map((c) => (
            <View key={c.id} style={styles.contactRow}>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 }}
                onPress={() => handleDial(c.phone)}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name="person-outline" size={18} color={colors.forest} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactName}>
                    {c.name} · {c.relation}
                  </Text>
                  <Text style={styles.contactNum}>{c.phone}</Text>
                </View>
                <Ionicons name="call" size={18} color={colors.forest} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleDeleteContact(c.id)} style={{ paddingLeft: 10 }}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </TouchableOpacity>
            </View>
          ))
        )}
      </Card>

      {/* Collapsible Alert History */}
      <Card>
        <TouchableOpacity
          style={styles.rowBetween}
          onPress={() => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setShowHistory((v) => !v);
          }}
        >
          <Text style={styles.sectionH}>
            Emergency Alert History ({queuedSos.length + alerts.length})
          </Text>
          <Ionicons name={showHistory ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
        </TouchableOpacity>
        {showHistory ? (
          [...queuedSos, ...alerts].length === 0 ? (
            <Text style={styles.muted}>No alerts dispatched.</Text>
          ) : (
            [...queuedSos, ...alerts].map((a) => (
              <View key={a.id} style={styles.alertRow}>
                <View style={styles.rowBetween}>
                  <Text style={styles.contactName}>{a.alertType.replace(/_/g, ' ')}</Text>
                  <StatusPill status={a.deliveryStatus} />
                </View>
                <Text style={styles.muted}>{a.message}</Text>
                <Text style={styles.timeText}>{new Date(a.createdAt).toLocaleString()}</Text>
              </View>
            ))
          )
        ) : null}
      </Card>

      <Modal visible={showAddContact} animationType="slide" onRequestClose={() => setShowAddContact(false)}>
        <View style={styles.modalBody}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Add Trusted Emergency Contact</Text>
            <TouchableOpacity onPress={() => setShowAddContact(false)}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.muted, { marginBottom: 14 }]}>
            Saved on this device for quick access, even without signal.
          </Text>
          <TextField label="Contact Name *" value={cName} onChangeText={setCName} placeholder="Meera Sharma" />
          <TextField label="Relation" value={cRelation} onChangeText={setCRelation} placeholder="Mum / Roommate / Guardian" />
          <TextField
            label="Phone Number *"
            value={cPhone}
            onChangeText={setCPhone}
            placeholder="+91 98710 XXXXX"
            keyboardType="phone-pad"
          />
          <PrimaryButton title="Save Contact" onPress={handleAddContact} loading={savingContact} />
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: spacing.md, paddingBottom: 40, backgroundColor: colors.sageBg, flexGrow: 1 },
  sosHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.danger,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  sosSub: { fontSize: 12, color: '#FEE2E2', marginTop: 2, lineHeight: 16 },
  dialGrid: { flexDirection: 'row', gap: 8, marginBottom: spacing.sm },
  dialTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  dialIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  dialNumber: { fontSize: 15, fontWeight: '800', color: colors.ink },
  dialLabel: { fontSize: 10, color: colors.muted, fontWeight: '600', marginTop: 1 },
  sectionH: { fontSize: 15, fontWeight: '700', color: colors.ink, marginBottom: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  typeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#FFFFFF',
  },
  typeChipActive: { backgroundColor: colors.danger, borderColor: colors.danger },
  typeChipText: { fontSize: 11, fontWeight: '700', color: colors.ink },
  locRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  locToggle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  coordsBadge: {
    fontSize: 11,
    color: colors.forest,
    fontWeight: '700',
    marginBottom: 10,
  },
  readyPct: { fontSize: 13, fontWeight: '800', color: colors.forest },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  checkText: { flex: 1, fontSize: 12, color: colors.ink },
  checkTextDone: { textDecorationLine: 'line-through', color: colors.muted },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.forestSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactName: { fontSize: 14, fontWeight: '700', color: colors.ink },
  contactNum: { fontSize: 12, color: colors.muted, marginTop: 1 },
  addLink: { fontSize: 13, fontWeight: '700', color: colors.forest },
  alertRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  muted: { fontSize: 12, color: colors.muted, marginTop: 2 },
  timeText: { fontSize: 10, color: colors.muted, marginTop: 3 },
  modalBody: { flex: 1, padding: spacing.lg, backgroundColor: colors.sageBg },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
});
