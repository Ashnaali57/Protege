import React, { useState } from 'react';
import { Image, LayoutAnimation, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, UIManager, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme/tokens';
import { PrimaryButton } from '../components/UI';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const HERO_IMG = require('../../assets/images/ppt_hero.jpg');

const LAYERS = [
  {
    id: 'safety',
    icon: 'shield-checkmark-outline' as const,
    title: '1. SAFETY — Verification Layer',
    desc: 'Fire NOC, Structural Stability, Electricity & Water proofs checked before listing.',
    human: 'Human Mechanism: Landlords submit official DFS/MCD/utility clearances; a trained human verifier confirms every flag.',
    tech: 'Enabling Tech: Computer vision pre-check flags tampered metadata, low clarity, and Delhi format mismatches.',
  },
  {
    id: 'fairness',
    icon: 'lock-closed-outline' as const,
    title: '2. FAIRNESS — Deposit Protection Layer',
    desc: 'Transparent 3-party deposit release approval ledger.',
    human: 'Human Mechanism: Release requires sign-off from Student + Landlord + Student Union / Legal Cell.',
    tech: 'Enabling Tech: Timestamped, auditable transaction trail with open dispute logs.',
  },
  {
    id: 'voice',
    icon: 'chatbubble-ellipses-outline' as const,
    title: '3. VOICE — Transparent Review Layer',
    desc: 'Verified student reviews protected from intimidation or deletion.',
    human: 'Human Mechanism: Only students with an institutional email or verified lease can review.',
    tech: 'Enabling Tech: Duplicate-review prevention and community/admin moderation.',
  },
  {
    id: 'care',
    icon: 'alert-circle-outline' as const,
    title: '4. CARE — Crisis Alert Layer',
    desc: 'Offline emergency contacts and SOS alert dispatch for dead-zone basements.',
    human: 'Human Mechanism: Essential Delhi helplines and trusted contacts cached directly on the student device.',
    tech: 'Enabling Tech: Offline SOS queuing with retry + BLE multi-hop mesh roadmap.',
  },
  {
    id: 'eco',
    icon: 'leaf-outline' as const,
    title: '5. SUSTAINABILITY — Eco-Health Layer',
    desc: 'Monthly utility records, walkthrough videos, and weekly student hygiene polls.',
    human: 'Human Mechanism: Landlords submit DJB/BSES bills & videos; residents vote weekly on hygiene.',
    tech: 'Enabling Tech: Automated Eco-Health scoring and sustainability audit logs.',
  },
];

export const SplashOnboardingScreen: React.FC<{ onContinue: () => void }> = ({ onContinue }) => {
  const [step, setStep] = useState(0);
  const [expandedId, setExpandedId] = useState<string>('safety');

  const toggleLayer = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedId((prev) => (prev === id ? '' : id));
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroCard}>
        <Image source={HERO_IMG} style={styles.heroImg} resizeMode="cover" />
        <View style={styles.heroOverlay}>
          <View style={styles.logoPill}>
            <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
            <Text style={styles.brand}>PROTÉGÉ</Text>
          </View>
          <Text style={styles.tagline}>Know the Safety Before You Rent.</Text>
          <Text style={styles.sub}>The Answer to Satya Niketan · Delhi Student Housing</Text>
        </View>
      </View>

      {step === 0 ? (
        <View style={styles.panel}>
          <Text style={styles.panelHeading}>Why PROTÉGÉ Exists</Text>
          <Text style={styles.body}>
            An MCD survey of 2,453 Delhi PGs found only 1.2% hold a Fire NOC, under 30% have sanctioned plans, and ~2 lakh PG rooms operate without visible records. PROTÉGÉ puts safety, deposit fairness, and verified student voice upfront.
          </Text>
          <View style={styles.statRow}>
            <View style={styles.statPill}>
              <Text style={styles.statVal}>1.2%</Text>
              <Text style={styles.statLbl}>Fire NOCs</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statVal}>3-Party</Text>
              <Text style={styles.statLbl}>Deposit Sign-off</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statVal}>100%</Text>
              <Text style={styles.statLbl}>Human Verified</Text>
            </View>
          </View>
          <PrimaryButton title="Explore the 5 Protection Layers" onPress={() => setStep(1)} style={{ marginTop: 14 }} />
          <TouchableOpacity onPress={onContinue} style={styles.skipLink}>
            <Text style={styles.skipText}>Skip to Sign In</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.panel}>
          <Text style={styles.panelHeading}>Tap any layer to inspect how it works</Text>
          {LAYERS.map((l) => {
            const isOpen = expandedId === l.id;
            return (
              <TouchableOpacity
                key={l.id}
                style={[styles.layerCard, isOpen && styles.layerCardActive]}
                onPress={() => toggleLayer(l.id)}
                activeOpacity={0.85}
              >
                <View style={styles.layerRow}>
                  <View style={styles.layerIcon}>
                    <Ionicons name={l.icon} size={20} color={colors.forest} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.layerTitle}>{l.title}</Text>
                    <Text style={styles.layerDesc}>{l.desc}</Text>
                  </View>
                  <Ionicons
                    name={isOpen ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.muted}
                  />
                </View>
                {isOpen ? (
                  <View style={styles.layerDetail}>
                    <Text style={styles.detailText}>{l.human}</Text>
                    <Text style={[styles.detailText, { marginTop: 4, color: colors.forest }]}>{l.tech}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
          <PrimaryButton title="Get Started" onPress={onContinue} style={{ marginTop: 12 }} />
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.sageBg,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  heroCard: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.md,
    backgroundColor: colors.forest,
  },
  heroImg: {
    width: '100%',
    height: 185,
    opacity: 0.48,
  },
  heroOverlay: {
    position: 'absolute',
    inset: 0,
    padding: spacing.lg,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(20, 56, 42, 0.45)',
  },
  logoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    marginBottom: 8,
  },
  brand: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1.4,
  },
  tagline: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sub: {
    fontSize: 12,
    color: '#DCEEE4',
    marginTop: 3,
  },
  panel: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  panelHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: 10,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  statRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  statPill: {
    flex: 1,
    backgroundColor: colors.forestSoft,
    borderRadius: radius.md,
    padding: 10,
    alignItems: 'center',
  },
  statVal: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.forest,
  },
  statLbl: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 2,
  },
  skipLink: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  skipText: {
    color: colors.forest,
    fontWeight: '700',
    fontSize: 13,
  },
  layerCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 10,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  layerCardActive: {
    borderColor: colors.forest,
    backgroundColor: '#FAFDFB',
  },
  layerRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  layerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.forestSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  layerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  layerDesc: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  layerDetail: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  detailText: {
    fontSize: 12,
    color: colors.ink,
    lineHeight: 17,
  },
});
