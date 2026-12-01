/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1d2433',
    background: '#f7f5ef',
    backgroundElement: '#ffffff',
    backgroundSelected: '#e7e3d8',
    textSecondary: '#5b6272',
    accent: '#2f6fed',
    onAccent: '#ffffff',
    success: '#1f8a4c',
    danger: '#c2410c',
    border: '#e2ddd0',
  },
  dark: {
    text: '#f2f4f8',
    background: '#12151c',
    backgroundElement: '#1c212b',
    backgroundSelected: '#2a303c',
    textSecondary: '#a7aebb',
    accent: '#6d9bff',
    onAccent: '#0c1220',
    success: '#4ade80',
    danger: '#fb923c',
    border: '#2a303c',
  },
} as const;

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
