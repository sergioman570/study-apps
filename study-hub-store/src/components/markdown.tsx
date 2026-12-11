import { Fragment } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

// Small renderer for the markdown Grinch writes: paragraphs, "- " and "1. "
// lists (indented = nested), **bold**, *italic*. Raw links are shortened.
export function Markdown({ text, small }: { text: string; small?: boolean }) {
  // Fenced ``` blocks become one monospace block (diagrams, terminal output); the rest is line-based.
  const lines: string[] = [];
  const blocks = new Map<number, string>();
  let fence: string[] | null = null;
  for (const l of text.split('\n')) {
    if (/^\s*```/.test(l)) {
      if (fence) { blocks.set(lines.length, fence.join('\n')); lines.push('\u0000'); fence = null; } else fence = [];
      continue;
    }
    if (fence) fence.push(l); else lines.push(l);
  }
  if (fence) { blocks.set(lines.length, fence.join('\n')); lines.push('\u0000'); }
  return (
    <View style={{ gap: 6 }}>
      {lines.map((raw, i) => {
        if (blocks.has(i)) {
          return (
            <View key={i} style={styles.pre} testID="md-code">
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Text style={[styles.code, styles.preText]} selectable>{blocks.get(i)}</Text>
              </ScrollView>
            </View>
          );
        }
        if (!raw.trim()) return null;
        const t = raw.trim();
        const h = t.match(/^(#{1,4})\s+(.*)$/);
        if (h) return <ThemedText key={i} type={h[1].length === 1 ? 'subtitle' : 'smallBold'} style={h[1].length === 1 ? { fontSize: 20, lineHeight: 26 } : { fontSize: 16, marginTop: 6 }}><Inline text={h[2]} /></ThemedText>;
        if (/^\|?[\s:|-]+\|?$/.test(t) && t.includes('-') && t.includes('|')) return null;
        if (t.startsWith('|') && (t.match(/\|/g) ?? []).length >= 2) {
          const cells = t.replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
          const head = /^\|?[\s:|-]+\|?$/.test((lines[i + 1] ?? '').trim()) && (lines[i + 1] ?? '').includes('-');
          return (
            <View key={i} style={[styles.trow, head && styles.thead]}>
              {cells.map((cell, j) => (
                <ThemedText key={j} type={head || (j === 0 && cells.length > 1) ? 'smallBold' : 'small'} style={{ flex: j === 0 ? 2 : 3, lineHeight: 20 }}>
                  <Inline text={cell} />
                </ThemedText>
              ))}
            </View>
          );
        }
        const indent = raw.match(/^\s*/)![0].length;
        const bullet = raw.match(/^\s*(?:[-•]|(\d+[.)]|\([a-z]\)))\s+(.*)$/);
        const body = bullet ? bullet[2] : raw.trim();
        const isHeading = /^\*\*[^*]+\*\*$/.test(body) || /^[A-Z0-9][A-Z0-9 &/,'’():—-]{6,}:?$/.test(body) || /^[A-Z][^.!?]{2,60}:$/.test(body);
        return (
          <View key={i} style={[styles.row, { paddingLeft: bullet ? 8 + Math.min(indent, 6) * 4 : 0 }]}>
            {bullet ? <ThemedText type={small ? 'small' : 'default'} style={styles.mark}>{bullet[1] ?? '•'}</ThemedText> : null}
            <ThemedText type={isHeading ? 'smallBold' : small ? 'small' : 'default'} style={{ flex: 1, lineHeight: small ? 20 : 24 }}>
              <Inline text={body} />
            </ThemedText>
          </View>
        );
      })}
    </View>
  );
}

function Inline({ text }: { text: string }) {
  const tidy = text.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '\u0001$1\u0002$2\u0001').replace(/\(\s*(https:\/\/[^)\s]+)\s*\)/g, ' $1');
  const parts = tidy.split(/(\u0001[^\u0001]+\u0001|\*\*[^*]+\*\*|`[^`]+`|https:\/\/[^\s)\u0001]+|\*[^*\s][^*]*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('\u0001') ? <Text key={i} style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(p.slice(1, -1).split('\u0002')[1])}>{p.slice(1, -1).split('\u0002')[0]} ↗</Text>
        : p.startsWith('**') && p.endsWith('**') ? <Text key={i} style={{ fontWeight: '700', color: '#ffffff' }}>{p.slice(2, -2)}</Text>
        : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? <Text key={i} style={styles.code}>{p.slice(1, -1)}</Text>
        : p.startsWith('https://') ? <Text key={i} style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(p)}>{linkLabel(p)}</Text>
        : p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <Text key={i} style={{ fontStyle: 'italic' }}>{p.slice(1, -1)}</Text>
        : <Fragment key={i}>{p}</Fragment>,
      )}
    </>
  );
}

function linkLabel(u: string) {
  try { const x = new URL(u); return `${x.hostname.replace(/^www\./, '')} ↗`; } catch { return 'link ↗'; }
}

const styles = StyleSheet.create({
  pre: { backgroundColor: '#15132e', borderRadius: 12, borderWidth: 1, borderColor: '#2c2955', padding: 10 },
  preText: { backgroundColor: 'transparent', fontSize: 12.5, lineHeight: 18 },
  row: { flexDirection: 'row', gap: 6 },
  trow: { flexDirection: 'row', gap: 10, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#2c2955' },
  thead: { borderBottomWidth: 1, borderColor: '#8b5cf6' },
  mark: { minWidth: 14, color: '#c084fc' },
  code: { fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' }), backgroundColor: '#221f45', color: '#e9d5ff', fontSize: 14 },
  link: { color: '#c084fc', textDecorationLine: 'underline' },
});
