export const colors = {
  background: '#FAF7FD',
  surface: '#FFFFFF',
  surfaceMuted: '#F3ECFA',
  primary: '#8E6BB1',
  primaryDark: '#6A4A8C',
  primaryLight: '#EADEF6',
  accent: '#C9A227',
  accentDark: '#A9861D',
  accentLight: '#F7EDCB',
  text: '#2F2837',
  textMuted: '#7B7186',
  border: '#E6DCF0',
  success: '#3E8E5A',
  successLight: '#E4F2E9',
  warning: '#C98A1B',
  warningLight: '#FBF0DA',
  danger: '#B4453C',
  dangerLight: '#F8E3E1',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(47, 40, 55, 0.45)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
  display: 34,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const theme = {
  colors,
  spacing,
  radius,
  fontSize,
  fontWeight,
} as const;

export type Theme = typeof theme;
