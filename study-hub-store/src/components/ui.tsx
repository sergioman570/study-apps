import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Image as RNImage } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { Children, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Backdrop, MaxContentWidth, Spacing, TileGrad } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const LOGO = require('@/assets/images/logo-192.png');

export type IconName = ComponentProps<typeof Ionicons>['name'];

const glow = (color: string, radius = 18, opacity = 0.55): ViewStyle =>
  Platform.OS === 'web'
    ? ({ boxShadow: `0 0 ${radius}px ${Math.round(radius / 3)}px ${color}${Math.round(opacity * 255).toString(16).padStart(2, '0')}` } as ViewStyle)
    : { shadowColor: color, shadowOpacity: opacity, shadowRadius: radius / 2, shadowOffset: { width: 0, height: 0 }, elevation: 8 };

export function Screen({ children, scroll = true, edges = ['bottom', 'left', 'right'] }: { children: ReactNode; scroll?: boolean; edges?: ('top' | 'bottom' | 'left' | 'right')[] }) {
  const inner = <View style={styles.inner}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: Backdrop[1], overflow: 'hidden' }}>
      <LinearGradient colors={Backdrop} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={styles.orb} />
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        {scroll ? <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">{inner}</ScrollView> : <View style={styles.scroll}>{inner}</View>}
      </SafeAreaView>
    </View>
  );
}

export function Card({ children, style, accent }: { children: ReactNode; style?: ViewStyle; accent?: boolean }) {
  const c = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: c.backgroundElement, borderColor: accent ? c.accent : c.border }, accent && glow(c.glow, 16, 0.25), style]}>
      {children}
    </View>
  );
}

/** Rounded-square icon with a gradient and a soft purple glow (Study Hub's tile look, upgraded). */
export function IconTile({ icon, tone = 'purple', size = 48 }: { icon: IconName; tone?: string; size?: number }) {
  const g = TileGrad[tone] ?? TileGrad.purple;
  return (
    <View style={[{ width: size, height: size, borderRadius: size * 0.3 }, glow(g[0], size / 2.6, 0.45)]}>
      <LinearGradient colors={g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: size * 0.3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }]} />
      <View style={styles.tileIcon}><Ionicons name={icon} size={size * 0.5} color="#fff" /></View>
    </View>
  );
}

/** The Ace Lab Star-A mark with a purple glow. */
export function AppLogo({ size = 56 }: { size?: number }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size * 0.26 }, glow('#7c3aed', size / 2.4, 0.55)]}>
      {Platform.OS === 'web'
        // expo-image renders a lazy <img> on web, so the logo popped in late; RN Image loads at once.
        ? <RNImage source={LOGO} accessibilityLabel="Ace Lab" style={{ width: size, height: size, borderRadius: size * 0.26, borderWidth: 1, borderColor: 'rgba(192,132,252,0.35)' }} />
        : <Image source={LOGO} priority="high" cachePolicy="memory-disk" transition={0} accessibilityLabel="Ace Lab" style={{ width: size, height: size, borderRadius: size * 0.26, borderWidth: 1, borderColor: 'rgba(192,132,252,0.35)' }} />}
    </View>
  );
}

/** Square menu tile for grids (the "More" menu). */
export function MenuTile({ icon, label, sub, tone, href, onPress, testID }: { icon: IconName; label: string; sub?: string; tone?: string; href?: Href; onPress?: () => void; testID?: string }) {
  const c = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress ?? (() => href && router.push(href))}
      style={({ pressed }) => [styles.menuTile, { backgroundColor: c.backgroundElement, borderColor: c.border }, pressed && styles.pressed]}>
      <IconTile icon={icon} tone={tone} size={44} />
      <View style={{ gap: 2 }}>
        <ThemedText type="smallBold" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: label.length > 9 ? 14 : 16 }}>{label}</ThemedText>
        {sub ? <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} style={{ fontSize: 12, lineHeight: 16 }}>{sub}</ThemedText> : null}
      </View>
    </Pressable>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  // Pad the last row with invisible cells so every tile keeps the same width.
  const n = Children.toArray(children).filter(Boolean).length;
  const pad = (3 - (n % 3)) % 3;
  return (
    <View style={styles.grid}>
      {children}
      {Array.from({ length: pad }, (_, i) => <View key={`pad-${i}`} style={styles.tileSlot} pointerEvents="none" />)}
    </View>
  );
}

export function RowLink({ href, title, subtitle, right, icon, tone, onPress, testID, badge, progress, kicker }: { href?: Href; kicker?: string; title: string; subtitle?: string; right?: string; icon?: IconName; tone?: string; onPress?: () => void; testID?: string; badge?: string; progress?: number }) {
  const c = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="link" onPress={onPress ?? (() => href && router.push(href))} style={({ pressed }) => [styles.row, { backgroundColor: c.backgroundElement, borderColor: c.border }, pressed && styles.pressed]}>
      {icon ? <IconTile icon={icon} tone={tone} size={40} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        {kicker ? <ThemedText type="smallBold" style={{ fontSize: 12, letterSpacing: 1.2, color: c.accent2 }}>{kicker}</ThemedText> : null}
        <ThemedText type="smallBold" style={{ fontSize: 16 }} numberOfLines={2}>{title}</ThemedText>
        {subtitle ? <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>{subtitle}</ThemedText> : null}
        {badge ? <Badge text={badge} /> : null}
        {progress !== undefined ? <View style={{ marginTop: 6 }}><Bar value={progress} height={5} /></View> : null}
      </View>
      {right ? <ThemedText type="smallBold" style={{ color: c.accent2 }}>{right}</ThemedText> : null}
      <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
    </Pressable>
  );
}

export function Button({ title, onPress, kind = 'primary', disabled, testID, icon, busy }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'ghost'; disabled?: boolean; testID?: string; icon?: IconName; busy?: boolean }) {
  const c = useTheme();
  const primary = kind === 'primary';
  const content = (
    <View style={styles.btnInner}>
      {busy ? <ActivityIndicator color="#fff" /> : icon ? <Ionicons name={icon} size={18} color={primary ? '#fff' : c.accent2} /> : null}
      <ThemedText type="smallBold" style={{ fontSize: 16, color: primary ? '#fff' : kind === 'ghost' ? c.accent2 : c.text }}>{title}</ThemedText>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      aria-disabled={disabled ? true : undefined}
      testID={testID}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary ? glow(c.glow, 16, 0.35) : { backgroundColor: kind === 'ghost' ? 'transparent' : c.backgroundSelected, borderColor: c.border, borderWidth: 1 },
        { opacity: disabled ? 0.45 : 1 },
        pressed && styles.pressed,
      ]}>
      {primary ? <LinearGradient colors={[c.accent2, c.accent, '#6d28d9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 14 }]} /> : null}
      {content}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  const c = useTheme();
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      {label ? <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText> : null}
      <TextInput placeholderTextColor={c.textSecondary} {...rest} style={[styles.field, { color: c.text, backgroundColor: c.background, borderColor: c.border }, style]} />
    </View>
  );
}

export function Bar({ value, height = 8 }: { value: number; height?: number }) {
  const c = useTheme();
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <View style={[styles.bar, { height, borderRadius: height / 2, backgroundColor: c.backgroundSelected }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
      {pct > 0 ? <LinearGradient colors={[c.accent, c.accent2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${pct}%`, height: '100%', borderRadius: height / 2 }} /> : null}
    </View>
  );
}

export function Badge({ text, tone = 'danger' }: { text: string; tone?: 'danger' | 'accent' | 'success' | 'warn' }) {
  const c = useTheme();
  const col = tone === 'accent' ? c.accent2 : tone === 'success' ? c.success : tone === 'warn' ? c.warn : c.danger;
  return (
    <View style={[styles.badge, { borderColor: col, backgroundColor: `${col}1f` }]}>
      <ThemedText type="smallBold" style={{ color: col, fontSize: 11, lineHeight: 14 }}>{text}</ThemedText>
    </View>
  );
}

export function Chip({ label, on, onPress, testID }: { label: string; on?: boolean; onPress: () => void; testID?: string }) {
  const c = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={[styles.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentSoft : c.backgroundElement }, on && glow(c.glow, 10, 0.35)]}>
      <ThemedText type="smallBold" style={{ fontSize: 14, color: on ? '#fff' : c.textSecondary }}>{label}</ThemedText>
    </Pressable>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.section}>{children}</ThemedText>
      {action}
    </View>
  );
}

export function Hero({ title, sub, icon, tone, right, logo }: { title: string; sub?: string; icon?: IconName; tone?: string; right?: ReactNode; logo?: boolean }) {
  return (
    <View style={styles.hero}>
      {logo ? <AppLogo /> : icon ? <IconTile icon={icon} tone={tone} size={56} /> : null}
      <View style={{ flex: 1, gap: 4 }}>
        <ThemedText type="subtitle" style={{ fontSize: 26, lineHeight: 32 }}>{title}</ThemedText>
        {sub ? <ThemedText themeColor="textSecondary">{sub}</ThemedText> : null}
      </View>
      {right}
    </View>
  );
}

export function Empty({ icon = 'sparkles', title, sub, children }: { icon?: IconName; title: string; sub?: string; children?: ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
      <IconTile icon={icon} size={56} />
      <ThemedText type="smallBold" style={{ fontSize: 18, textAlign: 'center' }}>{title}</ThemedText>
      {sub ? <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>{sub}</ThemedText> : null}
      {children}
    </Card>
  );
}

export function Loading() {
  const c = useTheme();
  return <View style={{ padding: 32, alignItems: 'center' }}><ActivityIndicator color={c.accent2} size="large" /></View>;
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, padding: Spacing.three, gap: 12, paddingBottom: 40 },
  orb: { position: 'absolute', top: -120, right: -80, width: 320, height: 320, borderRadius: 160, backgroundColor: '#7c3aed', opacity: 0.14 },
  card: { borderWidth: 1, borderRadius: 20, padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 18, padding: 14, minHeight: 64, gap: 12 },
  button: { borderRadius: 14, minHeight: 50, paddingHorizontal: Spacing.three, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { overflow: 'hidden', width: '100%' },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, minHeight: 38, justifyContent: 'center' },
  section: { textTransform: 'uppercase', letterSpacing: 1, fontSize: 12 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tileSlot: { flexGrow: 1, flexBasis: '28%', minWidth: 96 },
  menuTile: { flexGrow: 1, flexBasis: '28%', minWidth: 96, minHeight: 124, borderWidth: 1, borderRadius: 20, padding: 12, gap: 10, justifyContent: 'space-between' },
  tileIcon: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  field: { borderWidth: 1, borderRadius: 14, minHeight: 50, paddingHorizontal: 14, fontSize: 16 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
});
