import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { apiRequest, getApiBaseUrl, setApiBaseUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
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

export const NotificationsProfileScreen: React.FC = () => {
  const { user, logout, refreshUser, refreshUnreadCount } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [collegeName, setCollegeName] = useState(user?.studentProfile?.collegeName || '');
  const [instEmail, setInstEmail] = useState(user?.studentProfile?.institutionalEmail || '');
  const [address, setAddress] = useState(user?.landlordProfile?.address || '');
  const [serverUrl, setServerUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ notifications: any[] }>('/api/notifications');
      setNotifications(res.notifications || []);
      await refreshUnreadCount();
    } catch {
      // Ignore offline
    } finally {
      setRefreshing(false);
    }
  }, [refreshUnreadCount]);

  useEffect(() => {
    loadNotifications();
    getApiBaseUrl().then(setServerUrl);
  }, [loadNotifications]);

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    await loadNotifications();
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: {
          name: name.trim(),
          phone: phone.trim() || null,
          ...(user?.role === 'STUDENT'
            ? { collegeName: collegeName.trim() || null, institutionalEmail: instEmail.trim() || null }
            : {}),
          ...(user?.role === 'LANDLORD' ? { address: address.trim() || null } : {}),
        },
      });
      await setApiBaseUrl(serverUrl);
      await refreshUser();
      setNotice('Profile & settings saved.');
    } catch (e: any) {
      setError(e.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadNotifications();
          }}
        />
      }
    >
      <View style={styles.headerCard}>
        <Text style={styles.title}>{user?.name}</Text>
        <Text style={styles.sub}>
          {user?.email} · Role: {user?.role}
        </Text>
      </View>

      {notice ? <Banner type="success" text={notice} /> : null}
      {error ? <Banner type="error" text={error} /> : null}

      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionH}>Notifications & Alerts</Text>
          {notifications.some((n) => !n.isRead) ? (
            <TouchableOpacity onPress={handleMarkAllRead}>
              <Text style={styles.link}>Mark all read</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {notifications.length === 0 ? (
          <EmptyState title="No notifications yet" subtitle="Verification, deposit, and safety alerts appear here." />
        ) : (
          notifications.slice(0, 10).map((n) => (
            <View key={n.id} style={[styles.notifRow, !n.isRead && styles.notifUnread]}>
              <View style={styles.rowBetween}>
                <Text style={styles.notifTitle}>{n.title}</Text>
                <StatusPill status={n.type} />
              </View>
              <Text style={styles.notifBody}>{n.message}</Text>
              <Text style={styles.notifTime}>{new Date(n.createdAt).toLocaleString()}</Text>
            </View>
          ))
        )}
      </Card>

      <Card>
        <Text style={styles.sectionH}>Profile & Settings</Text>
        <TextField label="Full Name" value={name} onChangeText={setName} />
        <TextField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        {user?.role === 'STUDENT' ? (
          <>
            <TextField label="College / University" value={collegeName} onChangeText={setCollegeName} />
            <TextField
              label="Institutional Email (.edu / .ac.in)"
              value={instEmail}
              onChangeText={setInstEmail}
              autoCapitalize="none"
            />
          </>
        ) : null}
        {user?.role === 'LANDLORD' ? (
          <TextField label="Property / Office Address" value={address} onChangeText={setAddress} />
        ) : null}
        <TextField
          label="Backend API Server URL"
          value={serverUrl}
          onChangeText={setServerUrl}
          autoCapitalize="none"
        />
        <PrimaryButton title="Save Profile & Settings" onPress={handleSaveProfile} loading={saving} />
        <OutlineButton
          title="Logout"
          icon="log-out-outline"
          onPress={logout}
          style={{ marginTop: 10, borderColor: colors.danger }}
          textStyle={{ color: colors.danger }}
        />
      </Card>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: spacing.md, paddingBottom: 40, backgroundColor: colors.sageBg, flexGrow: 1 },
  headerCard: { backgroundColor: colors.forest, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm },
  title: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: '#D3E7DC', marginTop: 3 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionH: { fontSize: 15, fontWeight: '800', color: colors.ink, marginBottom: 8 },
  link: { fontSize: 12, fontWeight: '700', color: colors.forest },
  notifRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  notifUnread: { backgroundColor: colors.forestSoft, paddingHorizontal: 8, borderRadius: 6 },
  notifTitle: { fontSize: 13, fontWeight: '700', color: colors.ink, flex: 1, marginRight: 8 },
  notifBody: { fontSize: 12, color: colors.muted, marginTop: 3 },
  notifTime: { fontSize: 10, color: colors.muted, marginTop: 3 },
});
