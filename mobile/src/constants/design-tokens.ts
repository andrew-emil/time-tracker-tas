export interface ThemePalette {
  canvas: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  emerald: string;
  emeraldSoft: string;
  amber: string;
  amberSoft: string;
  rose: string;
  roseSoft: string;
  indigo: string;
  indigoSoft: string;
  tabBar: string;
  tabBarBorder: string;
}

export const Palettes: Record<'light' | 'dark', ThemePalette> = {
  light: {
    canvas: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceElevated: '#F1F5F9',
    border: '#E2E8F0',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    primary: '#4F46E5',
    primarySoft: '#EEF2FF',
    primaryText: '#FFFFFF',
    emerald: '#059669',
    emeraldSoft: '#ECFDF5',
    amber: '#D97706',
    amberSoft: '#FFFBEB',
    rose: '#E11D48',
    roseSoft: '#FFF1F2',
    indigo: '#4F46E5',
    indigoSoft: '#EEF2FF',
    tabBar: '#FFFFFF',
    tabBarBorder: '#E2E8F0',
  },
  dark: {
    canvas: '#090D16',
    surface: '#111827',
    surfaceElevated: '#1E293B',
    border: '#1F2937',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    primary: '#6366F1',
    primarySoft: 'rgba(99, 102, 241, 0.16)',
    primaryText: '#FFFFFF',
    emerald: '#10B981',
    emeraldSoft: 'rgba(16, 185, 129, 0.15)',
    amber: '#F59E0B',
    amberSoft: 'rgba(245, 158, 11, 0.15)',
    rose: '#FB7185',
    roseSoft: 'rgba(251, 113, 133, 0.15)',
    indigo: '#818CF8',
    indigoSoft: 'rgba(129, 140, 248, 0.16)',
    tabBar: '#111827',
    tabBarBorder: '#1F2937',
  },
};

export const Space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;
