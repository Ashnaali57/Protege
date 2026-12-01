import React, { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { getApiBaseUrl, setApiBaseUrl } from '../api/client';
import { sectionImages } from '../assets/media';
import { colors, radius, spacing } from '../theme/tokens';
import { Banner, Card, OutlineButton, PrimaryButton, TextField } from '../components/UI';

export const AuthScreen: React.FC<{ onBackToIntro?: () => void }> = ({ onBackToIntro }) => {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<'STUDENT' | 'LANDLORD'>('STUDENT');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [institutionalEmail, setInstitutionalEmail] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [serverSavedMsg, setServerSavedMsg] = useState<string | null>(null);
  const [testingConn, setTestingConn] = useState(false);

  useEffect(() => {
    getApiBaseUrl().then(setServerUrl);
  }, []);

  const handleSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim() || undefined,
          role,
          ...(role === 'STUDENT'
            ? {
                collegeName: collegeName.trim() || undefined,
                institutionalEmail: institutionalEmail.trim() || undefined,
              }
            : {
                address: address.trim() || undefined,
              }),
        });
      }
    } catch (e: any) {
      setError(e.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError(null);
    setBusy(true);
    try {
      await login(demoEmail, 'Protege@2026');
    } catch (e: any) {
      setError(`${e.message}. Ensure backend is running at ${serverUrl}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveServerUrl = async () => {
    await setApiBaseUrl(serverUrl);
    setTestingConn(true);
    setError(null);
    setServerSavedMsg(null);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(`${serverUrl.trim().replace(/\/+$/, '')}/api/health`, {
        signal: ctrl.signal,
        headers: { 'X-Pinggy-No-Screen': 'true' },
      });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setServerSavedMsg('Connected to PROTÉGÉ backend successfully!');
    } catch (e: any) {
      setError(`Saved URL, but backend is unreachable at ${serverUrl}: ${e?.message || 'Network timeout'}`);
    } finally {
      setTestingConn(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Image source={sectionImages.hero} style={styles.bannerThumb} resizeMode="cover" />
        <Text style={styles.title}>PROTÉGÉ</Text>
        <Text style={styles.subtitle}>Know the Safety Before You Rent.</Text>
      </View>

      <Card>
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, mode === 'login' && styles.tabBtnActive]}
            onPress={() => {
              setMode('login');
              setError(null);
            }}
          >
            <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, mode === 'register' && styles.tabBtnActive]}
            onPress={() => {
              setMode('register');
              setError(null);
            }}
          >
            <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>
              Create Account
            </Text>
          </TouchableOpacity>
        </View>

        {error ? <Banner type="error" text={error} /> : null}

        {mode === 'register' ? (
          <>
            <Text style={styles.roleLabel}>I am registering as:</Text>
            <View style={styles.roleRow}>
              <TouchableOpacity
                style={[styles.roleChip, role === 'STUDENT' && styles.roleChipActive]}
                onPress={() => setRole('STUDENT')}
              >
                <Text style={[styles.roleChipText, role === 'STUDENT' && styles.roleChipTextActive]}>
                  Student
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.roleChip, role === 'LANDLORD' && styles.roleChipActive]}
                onPress={() => setRole('LANDLORD')}
              >
                <Text style={[styles.roleChipText, role === 'LANDLORD' && styles.roleChipTextActive]}>
                  PG Landlord
                </Text>
              </TouchableOpacity>
            </View>

            <TextField label="Full Name *" placeholder="e.g. Aarav Sharma" value={name} onChangeText={setName} />
            <TextField
              label="Phone Number"
              placeholder="+91 98XXXXXXXX"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
          </>
        ) : null}

        <TextField
          label="Email Address *"
          placeholder="student@du.ac.in"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextField
          label="Password *"
          placeholder="Minimum 6 characters"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        {mode === 'register' && role === 'STUDENT' ? (
          <>
            <TextField
              label="College / University"
              placeholder="e.g. Sri Venkateswara College, DU"
              value={collegeName}
              onChangeText={setCollegeName}
            />
            <TextField
              label="Institutional Email (optional for verified reviews)"
              placeholder="name@svc.du.ac.in"
              value={institutionalEmail}
              onChangeText={setInstitutionalEmail}
              autoCapitalize="none"
            />
          </>
        ) : null}

        {mode === 'register' && role === 'LANDLORD' ? (
          <TextField
            label="Property / Office Address"
            placeholder="Satya Niketan, South Campus"
            value={address}
            onChangeText={setAddress}
          />
        ) : null}

        <PrimaryButton
          title={mode === 'login' ? 'Sign In' : `Register as ${role === 'STUDENT' ? 'Student' : 'Landlord'}`}
          onPress={handleSubmit}
          loading={busy}
          style={{ marginTop: 6 }}
        />
      </Card>

      <Card>
        <Text style={styles.demoTitle}>Quick Demo Pilot Accounts (Satya Niketan)</Text>
        <Text style={styles.demoSub}>
          Password for seeded accounts: Protege@2026
        </Text>
        <View style={{ gap: 8, marginTop: 8 }}>
          <OutlineButton
            title="Sign in as Student (Ananya · DU)"
            icon="school-outline"
            onPress={() => handleDemoLogin('student@du.ac.in')}
          />
          <OutlineButton
            title="Sign in as PG Landlord (Rajesh)"
            icon="business-outline"
            onPress={() => handleDemoLogin('landlord@protege.in')}
          />
          <OutlineButton
            title="Sign in as Verifier / Union Legal Cell (Admin)"
            icon="shield-checkmark-outline"
            onPress={() => handleDemoLogin('verifier@protege.in')}
          />
        </View>
      </Card>

      <TouchableOpacity
        style={styles.configToggle}
        onPress={() => setShowServerConfig((v) => !v)}
      >
        <Text style={styles.configToggleText}>
          {showServerConfig ? 'Hide Backend Server URL' : 'Configure Backend Server URL'}
        </Text>
      </TouchableOpacity>

      {showServerConfig ? (
        <Card>
          <TextField
            label="Backend API Base URL"
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            placeholder="http://localhost:4000"
          />
          {serverSavedMsg ? <Banner type="success" text={serverSavedMsg} /> : null}
          <OutlineButton
            title={testingConn ? 'Testing connection...' : 'Save & Test Connection'}
            onPress={handleSaveServerUrl}
          />
        </Card>
      ) : null}

      {onBackToIntro ? (
        <TouchableOpacity onPress={onBackToIntro} style={styles.configToggle}>
          <Text style={styles.configToggleText}>View PROTÉGÉ Onboarding</Text>
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.sageBg,
    padding: spacing.md,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.md,
    marginTop: spacing.sm,
  },
  bannerThumb: {
    width: '100%',
    height: 110,
    borderRadius: radius.md,
    marginBottom: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.forest,
    letterSpacing: 1.2,
  },
  subtitle: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.sageBg,
    borderRadius: radius.sm,
    padding: 4,
    marginBottom: spacing.md,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 6,
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  tabTextActive: {
    color: colors.forest,
    fontWeight: '700',
  },
  roleLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: 6,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: spacing.md,
  },
  roleChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  roleChipActive: {
    borderColor: colors.forest,
    backgroundColor: colors.forestSoft,
  },
  roleChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  roleChipTextActive: {
    color: colors.forest,
    fontWeight: '700',
  },
  demoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  demoSub: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 2,
  },
  configToggle: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  configToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.forest,
  },
});
