// Original artwork for each class: a gradient band in the class colour with a few drawn subject motifs.
// Built from Ionicons shapes only (no images, nothing trademarked), so it works offline and in every theme.
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { TileGrad } from '@/constants/theme';

type Icon = ComponentProps<typeof Ionicons>['name'];
const MOTIFS: Record<string, Icon[]> = {
  CST8182: ['git-network', 'wifi', 'server', 'globe'],
  CST8207: ['terminal', 'code-slash', 'hardware-chip', 'folder-open'],
  CST8202: ['desktop', 'construct', 'shield-checkmark', 'settings'],
  ENL1004: ['chatbubbles', 'document-text', 'mic', 'mail'],
  DSN2003: ['sparkles', 'bulb', 'color-palette', 'planet'],
};
const BY_ICON: Record<string, Icon[]> = {
  calculator: ['calculator', 'stats-chart', 'shapes', 'analytics'],
  flask: ['flask', 'leaf', 'magnet', 'nuclear'],
  book: ['book', 'bookmark', 'library', 'create'],
};

export function ClassArt({ code, icon, tone, children }: { code?: string; icon: string; tone: string; children: ReactNode }) {
  const g = TileGrad[tone] ?? TileGrad.purple;
  const m = (code && MOTIFS[code]) || BY_ICON[icon] || [icon as Icon, 'sparkles', 'school', 'star'];
  return (
    <View testID="class-art" style={styles.wrap}>
      <LinearGradient colors={[`${g[1]}cc`, '#120f2a']} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[styles.orb, { backgroundColor: g[0], right: -40, top: -50 }]} />
      <View pointerEvents="none" style={[styles.orb, { backgroundColor: g[1], width: 120, height: 120, left: -40, bottom: -60, opacity: 0.18 }]} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Ionicons name={m[0]} size={92} color="rgba(255,255,255,0.10)" style={{ position: 'absolute', right: 14, top: 10, transform: [{ rotate: '-12deg' }] }} />
        <Ionicons name={m[1]} size={28} color="rgba(255,255,255,0.14)" style={{ position: 'absolute', right: 120, top: 14 }} />
        <Ionicons name={m[2]} size={22} color="rgba(255,255,255,0.12)" style={{ position: 'absolute', right: 96, bottom: 16 }} />
        <Ionicons name={m[3]} size={18} color="rgba(255,255,255,0.12)" style={{ position: 'absolute', right: 20, bottom: 12 }} />
      </View>
      <View style={{ padding: 16 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', marginBottom: 14 },
  orb: { position: 'absolute', width: 180, height: 180, borderRadius: 999, opacity: 0.28 },
});
