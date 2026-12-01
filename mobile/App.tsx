import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { colors } from './src/theme/tokens';
import { SplashOnboardingScreen } from './src/screens/SplashOnboardingScreen';
import { AuthScreen } from './src/screens/AuthScreen';
import { StudentDiscoverScreen } from './src/screens/StudentDiscoverScreen';
import { PgDetailScreen } from './src/screens/PgDetailScreen';
import { DepositDashboardScreen } from './src/screens/DepositDashboardScreen';
import { EmergencyCareScreen } from './src/screens/EmergencyCareScreen';
import { LandlordDashboardScreen } from './src/screens/LandlordDashboardScreen';
import { AdminDashboardScreen } from './src/screens/AdminDashboardScreen';
import { NotificationsProfileScreen } from './src/screens/NotificationsProfileScreen';

const MainShell: React.FC = () => {
  const { user, loading, unreadNotifications } = useAuth();
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [selectedPgId, setSelectedPgId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>('home');

  if (loading) {
    return (
      <View style={styles.splash}>
        <Text style={styles.splashBrand}>PROTÉGÉ</Text>
        <Text style={styles.splashTag}>Know the Safety Before You Rent.</Text>
        <ActivityIndicator color="#FFFFFF" size="large" style={{ marginTop: 18 }} />
      </View>
    );
  }

  if (!user) {
    if (showOnboarding) {
      return <SplashOnboardingScreen onContinue={() => setShowOnboarding(false)} />;
    }
    return <AuthScreen onBackToIntro={() => setShowOnboarding(true)} />;
  }

  const tabs =
    user.role === 'ADMIN'
      ? [
          { key: 'home', label: 'Verify', icon: 'shield-checkmark-outline' as const },
          { key: 'discover', label: 'PGs', icon: 'search-outline' as const },
          { key: 'deposits', label: 'Deposits', icon: 'wallet-outline' as const },
          { key: 'help', label: 'Crisis', icon: 'alert-circle-outline' as const },
          { key: 'profile', label: 'Profile', icon: 'person-outline' as const },
        ]
      : user.role === 'LANDLORD'
      ? [
          { key: 'home', label: 'My PGs', icon: 'business-outline' as const },
          { key: 'deposits', label: 'Deposits', icon: 'wallet-outline' as const },
          { key: 'discover', label: 'Directory', icon: 'search-outline' as const },
          { key: 'help', label: 'Crisis', icon: 'alert-circle-outline' as const },
          { key: 'profile', label: 'Profile', icon: 'person-outline' as const },
        ]
      : [
          { key: 'home', label: 'Discover', icon: 'search-outline' as const },
          { key: 'deposits', label: 'Deposits', icon: 'wallet-outline' as const },
          { key: 'help', label: 'SOS Help', icon: 'call-outline' as const },
          { key: 'profile', label: 'Profile', icon: 'person-outline' as const },
        ];

  const validTab = tabs.some((t) => t.key === activeTab) ? activeTab : 'home';

  const renderScreen = () => {
    if (selectedPgId) {
      return (
        <PgDetailScreen
          pgId={selectedPgId}
          onBack={() => setSelectedPgId(null)}
          onNavigateTab={(tab) => {
            setSelectedPgId(null);
            setActiveTab(tab);
          }}
        />
      );
    }

    if (validTab === 'deposits') return <DepositDashboardScreen />;
    if (validTab === 'help') return <EmergencyCareScreen />;
    if (validTab === 'profile') return <NotificationsProfileScreen />;
    if (validTab === 'discover') return <StudentDiscoverScreen onOpenPg={setSelectedPgId} />;

    if (user.role === 'ADMIN') return <AdminDashboardScreen onOpenPg={setSelectedPgId} />;
    if (user.role === 'LANDLORD') return <LandlordDashboardScreen onOpenPg={setSelectedPgId} />;
    return <StudentDiscoverScreen onOpenPg={setSelectedPgId} />;
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.topHeader}>
        <View>
          <Text style={styles.headerBrand}>PROTÉGÉ</Text>
          <Text style={styles.headerRole}>
            {user.role === 'ADMIN'
              ? 'Verifier / Legal Cell'
              : user.role === 'LANDLORD'
              ? 'PG Landlord'
              : 'Student Protection'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.bellBtn}
          onPress={() => {
            setSelectedPgId(null);
            setActiveTab('profile');
          }}
        >
          <Ionicons name="notifications-outline" size={22} color={colors.forest} />
          {unreadNotifications > 0 ? (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{unreadNotifications}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

      <View style={{ flex: 1 }}>{renderScreen()}</View>

      <View style={styles.bottomBar}>
        {tabs.map((t) => {
          const active = !selectedPgId && validTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={styles.tabItem}
              onPress={() => {
                setSelectedPgId(null);
                setActiveTab(t.key);
              }}
            >
              <Ionicons
                name={t.icon}
                size={21}
                color={active ? colors.forest : colors.muted}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MainShell />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: Platform.OS === 'android' ? 24 : 0,
  },
  splash: {
    flex: 1,
    backgroundColor: colors.forest,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  splashBrand: { fontSize: 32, fontWeight: '800', color: '#FFFFFF', letterSpacing: 1.5 },
  splashTag: { fontSize: 14, color: '#D3E7DC', marginTop: 6 },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerBrand: { fontSize: 18, fontWeight: '800', color: colors.forest, letterSpacing: 0.8 },
  headerRole: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  bellBtn: { padding: 6, position: 'relative' },
  bellBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: colors.danger,
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 11, color: colors.muted, marginTop: 2, fontWeight: '600' },
  tabLabelActive: { color: colors.forest, fontWeight: '800' },
});
