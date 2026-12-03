import type { ThemeKey, WidgetTheme } from '../types/widget';

export const WIDGET_THEMES: Record<ThemeKey, WidgetTheme> = {
  ramen_cream: {
    key: 'ramen_cream',
    name: 'Ramen Cream',
    bg: '#FAF6EE',
    surface: '#F2EADC',
    border: '#DED0BA',
    accent: '#EA580C',
    text: '#1C1917',
    muted: '#78716C',
    isDark: false,
  },
  midnight_slate: {
    key: 'midnight_slate',
    name: 'Midnight Slate',
    bg: '#18181B',
    surface: '#27272A',
    border: '#3F3F46',
    accent: '#F59E0B',
    text: '#F4F4F5',
    muted: '#A1A1AA',
    isDark: true,
  },
  matcha_desk: {
    key: 'matcha_desk',
    name: 'Matcha Desk',
    bg: '#F1F6F1',
    surface: '#E2ECE2',
    border: '#C1D4C1',
    accent: '#15803D',
    text: '#142218',
    muted: '#576C5C',
    isDark: false,
  },
  sunset_warmth: {
    key: 'sunset_warmth',
    name: 'Sunset Warmth',
    bg: '#FFF7ED',
    surface: '#FEEBD6',
    border: '#F5D0AC',
    accent: '#DC2626',
    text: '#291710',
    muted: '#88624E',
    isDark: false,
  },
};

export const THEME_LIST: WidgetTheme[] = Object.values(WIDGET_THEMES);
