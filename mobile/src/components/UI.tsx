import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  TextInputProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme/tokens';

export const Card: React.FC<{ children: React.ReactNode; style?: any }> = ({ children, style }) => (
  <View style={[styles.card, style]}>{children}</View>
);

export const SectionHeader: React.FC<{ title: string; subtitle?: string; right?: React.ReactNode }> = ({
  title,
  subtitle,
  right,
}) => (
  <View style={styles.sectionHeader}>
    <View style={{ flex: 1 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
    {right}
  </View>
);

export const SafetyBadge: React.FC<{ status: string; score?: number }> = ({ status, score }) => {
  const isVerified = status === 'VERIFIED';
  const isPartial = status === 'PARTIALLY_VERIFIED';

  const bg = isVerified ? colors.verifiedBg : isPartial ? colors.pendingBg : colors.dangerBg;
  const fg = isVerified ? colors.verified : isPartial ? colors.pending : colors.danger;
  const label = isVerified
    ? `Verified Safe${score !== undefined ? ` · ${score}/100` : ''}`
    : isPartial
    ? `Partial Checks${score !== undefined ? ` · ${score}/100` : ''}`
    : 'Unverified · Not Officially Safe';

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Ionicons
        name={isVerified ? 'shield-checkmark' : isPartial ? 'time-outline' : 'warning-outline'}
        size={13}
        color={fg}
      />
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
};

export const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  let bg = colors.pendingBg;
  let fg = colors.pending;
  if (['VERIFIED', 'APPROVED', 'RELEASED', 'RESOLVED', 'DELIVERED_TO_SERVER', 'ACTIVE_TRACKED'].includes(status)) {
    bg = colors.verifiedBg;
    fg = colors.verified;
  } else if (['REJECTED', 'EXPIRED', 'DISPUTED', 'CRITICAL', 'HIGH', 'ESCALATED'].includes(status)) {
    bg = colors.dangerBg;
    fg = colors.danger;
  } else if (['UNDER_REVIEW', 'IN_PROGRESS', 'ACKNOWLEDGED'].includes(status)) {
    bg = colors.infoBg;
    fg = colors.info;
  }

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color: fg }]}>{status.replace(/_/g, ' ')}</Text>
    </View>
  );
};

export const PrimaryButton: React.FC<{
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  danger?: boolean;
  style?: any;
}> = ({ title, onPress, loading, disabled, danger, style }) => (
  <TouchableOpacity
    style={[
      styles.primaryBtn,
      danger && { backgroundColor: colors.danger },
      (disabled || loading) && { opacity: 0.6 },
      style,
    ]}
    onPress={onPress}
    disabled={disabled || loading}
    activeOpacity={0.8}
  >
    {loading ? (
      <ActivityIndicator color="#FFFFFF" size="small" />
    ) : (
      <Text style={styles.primaryBtnText}>{title}</Text>
    )}
  </TouchableOpacity>
);

export const OutlineButton: React.FC<{
  title: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: any;
  textStyle?: any;
}> = ({ title, onPress, icon, style, textStyle }) => (
  <TouchableOpacity style={[styles.outlineBtn, style]} onPress={onPress} activeOpacity={0.8}>
    {icon ? <Ionicons name={icon} size={16} color={colors.forest} style={{ marginRight: 6 }} /> : null}
    <Text style={[styles.outlineBtnText, textStyle]}>{title}</Text>
  </TouchableOpacity>
);

export const TextField: React.FC<
  TextInputProps & { label: string; error?: string; containerStyle?: any }
> = ({ label, error, containerStyle, style, ...rest }) => (
  <View style={[{ marginBottom: spacing.sm }, containerStyle]}>
    <Text style={styles.inputLabel}>{label}</Text>
    <TextInput
      placeholderTextColor="#8B968F"
      style={[styles.input, error ? { borderColor: colors.danger } : null, style]}
      {...rest}
    />
    {error ? <Text style={styles.inputError}>{error}</Text> : null}
  </View>
);

export const Banner: React.FC<{
  text: string;
  type?: 'error' | 'success' | 'info' | 'warning';
}> = ({ text, type = 'info' }) => {
  const map = {
    error: { bg: colors.dangerBg, fg: colors.danger, icon: 'alert-circle' as const },
    success: { bg: colors.verifiedBg, fg: colors.verified, icon: 'checkmark-circle' as const },
    warning: { bg: colors.pendingBg, fg: colors.pending, icon: 'warning' as const },
    info: { bg: colors.forestSoft, fg: colors.forest, icon: 'information-circle' as const },
  }[type];

  return (
    <View style={[styles.banner, { backgroundColor: map.bg }]}>
      <Ionicons name={map.icon} size={18} color={map.fg} style={{ marginRight: 8 }} />
      <Text style={[styles.bannerText, { color: map.fg }]}>{text}</Text>
    </View>
  );
};

export const EmptyState: React.FC<{ title: string; subtitle: string; icon?: keyof typeof Ionicons.glyphMap }> = ({
  title,
  subtitle,
  icon = 'document-text-outline',
}) => (
  <View style={styles.emptyBox}>
    <Ionicons name={icon} size={36} color={colors.muted} />
    <Text style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.emptySub}>{subtitle}</Text>
  </View>
);

export const StarRatingPicker: React.FC<{
  label: string;
  value: number;
  onChange: (n: number) => void;
}> = ({ label, value, onChange }) => (
  <View style={styles.starRow}>
    <Text style={styles.starLabel}>{label}</Text>
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity key={star} onPress={() => onChange(star)}>
          <Ionicons
            name={star <= value ? 'star' : 'star-outline'}
            size={22}
            color={star <= value ? colors.forest : '#A6B0AA'}
          />
        </TouchableOpacity>
      ))}
    </View>
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    gap: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  primaryBtn: {
    backgroundColor: colors.forest,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  outlineBtn: {
    borderWidth: 1,
    borderColor: colors.forest,
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {
    color: colors.forest,
    fontSize: 13,
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
  },
  inputError: {
    color: colors.danger,
    fontSize: 11,
    marginTop: 3,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: radius.sm,
    marginBottom: spacing.sm,
  },
  bannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  emptySub: {
    marginTop: 4,
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
  },
  starRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  starLabel: {
    fontSize: 13,
    color: colors.ink,
    fontWeight: '600',
    flex: 1,
  },
});
