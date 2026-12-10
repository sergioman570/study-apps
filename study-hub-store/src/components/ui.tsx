import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const c = useTheme();
  const inner = <View style={styles.inner}>{children}</View>;
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.background }}>
      {scroll ? <ScrollView contentContainerStyle={styles.scroll}>{inner}</ScrollView> : <View style={styles.scroll}>{inner}</View>}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = useTheme();
  return <View style={[styles.card, { backgroundColor: c.backgroundElement, borderColor: c.border }, style]}>{children}</View>;
}

export function RowLink({ href, title, subtitle, right }: { href: Href; title: string; subtitle?: string; right?: string }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(href)} style={({ pressed }) => [styles.row, { backgroundColor: c.backgroundElement, borderColor: c.border }, pressed && styles.pressed]}>
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold" style={{ fontSize: 16 }}>{title}</ThemedText>
          {subtitle ? <ThemedText type="small" themeColor="textSecondary">{subtitle}</ThemedText> : null}
        </View>
        {right ? <ThemedText type="smallBold" themeColor="textSecondary">{right}</ThemedText> : null}
        <ThemedText themeColor="textSecondary"> ›</ThemedText>
    </Pressable>
  );
}

export function Button({ title, onPress, kind = 'primary', disabled, testID }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary'; disabled?: boolean; testID?: string }) {
  const c = useTheme();
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: primary ? c.accent : c.backgroundElement, borderColor: primary ? c.accent : c.border, opacity: disabled ? 0.5 : 1 },
        pressed && styles.pressed,
      ]}>
      <ThemedText type="smallBold" style={{ fontSize: 16, color: primary ? c.onAccent : c.text }}>{title}</ThemedText>
    </Pressable>
  );
}

export function Bar({ value }: { value: number }) {
  const c = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: c.backgroundSelected }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <View style={{ width: `${Math.round(Math.min(1, value) * 100)}%`, height: '100%', backgroundColor: c.success, borderRadius: 4 }} />
    </View>
  );
}

export function Badge({ text }: { text: string }) {
  const c = useTheme();
  return (
    <View style={[styles.badge, { borderColor: c.danger }]}>
      <ThemedText type="smallBold" style={{ color: c.danger, fontSize: 11, lineHeight: 14 }}>{text}</ThemedText>
    </View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <ThemedText type="smallBold" themeColor="textSecondary" style={styles.section}>{children}</ThemedText>;
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, padding: Spacing.three, gap: Spacing.two },
  card: { borderWidth: 1, borderRadius: 14, padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, padding: Spacing.three, minHeight: 56, gap: Spacing.two },
  button: { borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: Spacing.three, alignItems: 'center', justifyContent: 'center' },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', width: '100%' },
  badge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, alignSelf: 'flex-start' },
  section: { marginTop: Spacing.three, textTransform: 'uppercase', letterSpacing: 0.6, fontSize: 12 },
  pressed: { opacity: 0.7 },
});
