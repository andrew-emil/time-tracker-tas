import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Radii, Space } from '@/constants/design-tokens';
import { useAppTheme } from '@/context/theme';
import type { TimeEntryStatus } from '@/types/api';

type BadgeVariant = TimeEntryStatus | 'working' | 'on-break' | 'off-duty';

export function StatusBadge({
  variant,
  label,
}: {
  variant: BadgeVariant;
  label?: string;
}) {
  const { colors } = useAppTheme();

  let bg = colors.surfaceElevated;
  let fg = colors.textSecondary;

  switch (variant) {
    case 'approved':
    case 'working':
      bg = colors.emeraldSoft;
      fg = colors.emerald;
      break;
    case 'pending':
    case 'on-break':
      bg = colors.amberSoft;
      fg = colors.amber;
      break;
    case 'corrected':
      bg = colors.indigoSoft;
      fg = colors.indigo;
      break;
    case 'off-duty':
      bg = colors.surfaceElevated;
      fg = colors.textMuted;
      break;
  }

  const text =
    label ??
    (variant === 'on-break'
      ? 'On Break'
      : variant === 'off-duty'
        ? 'Off Duty'
        : variant.charAt(0).toUpperCase() + variant.slice(1));

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <View style={[styles.dot, { backgroundColor: fg }]} />
      <Text style={[styles.label, { color: fg }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: Space.sm + 2,
    paddingVertical: 4,
    borderRadius: Radii.full,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
});
