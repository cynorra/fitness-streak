/** Single source of truth for colours. Warm, light, calm. */
export const theme = {
  bg: '#FAF7F2',          // app background (warm cream)
  surface: '#FFFFFF',     // cards
  surfaceAlt: '#F1ECE3',  // chips, inputs, tracks
  border: '#E6E0D6',
  text: '#1F2A24',        // primary text
  textMuted: '#6B7468',
  textFaint: '#9AA195',
  primary: '#2E7D5B',
  primaryDark: '#1F5C42',
  primaryTint: '#E5F1EA',
  onPrimary: '#FFFFFF',
  accent: '#D9822B',      // warm highlight (streak, flame)
  danger: '#D64545',
} as const;

export type Theme = typeof theme;
