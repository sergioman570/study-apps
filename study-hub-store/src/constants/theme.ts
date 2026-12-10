/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

// Ace Lab is dark-only: deep navy-violet with a purple glow.
const dark = {
  text: '#f4f2ff',
  background: '#0a0a1a',
  backgroundElement: '#15142c',
  backgroundSelected: '#221f45',
  textSecondary: '#a9a6c9',
  accent: '#8b5cf6',
  accent2: '#c084fc',
  accentSoft: '#2a1f5c',
  glow: '#8b5cf6',
  onAccent: '#ffffff',
  success: '#34d399',
  danger: '#fb7185',
  warn: '#fbbf24',
  border: '#2c2955',
} as const;

export const Colors = { light: dark, dark } as const;

/** Background gradient stops for every screen. */
export const Backdrop = ['#120c2e', '#0a0a1a', '#07070f'] as const;
/** Icon tile gradients, picked by family/kind. */
export const TileGrad: Record<string, readonly [string, string]> = {
  purple: ['#a855f7', '#6d28d9'],
  indigo: ['#818cf8', '#4338ca'],
  blue: ['#60a5fa', '#2563eb'],
  teal: ['#2dd4bf', '#0f766e'],
  green: ['#4ade80', '#15803d'],
  amber: ['#fbbf24', '#b45309'],
  rose: ['#fb7185', '#be123c'],
  pink: ['#f472b6', '#be185d'],
  slate: ['#94a3b8', '#475569'],
};

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
