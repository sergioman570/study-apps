import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

// Small renderer for the markdown Grinch writes: paragraphs, "- " and "1. "
// lists (indented = nested), **bold**, *italic*. Raw links are shortened.
export function Markdown({ text, small }: { text: string; small?: boolean }) {
  const lines = text.split('\n');
  return (
    <View style={{ gap: 6 }}>
      {lines.map((raw, i) => {
        if (!raw.trim()) return null;
        const indent = raw.match(/^\s*/)![0].length;
        const bullet = raw.match(/^\s*(?:[-•]|(\d+[.)]|\([a-z]\)))\s+(.*)$/);
        const body = bullet ? bullet[2] : raw.trim();
        const isHeading = /^[A-Z0-9][A-Z0-9 &/,'’():—-]{6,}:?$/.test(body) || /^[A-Z][^.!?]{2,60}:$/.test(body);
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
  const tidy = text.replace(/\s*\((?:\s*(?:https?:\/\/[^)\s]+|[;,]))+\s*\)/g, '').replace(/,?\s*https?:\/\/[^\s)]+/g, '').replace(/\(\s*\)/g, '');
  const parts = tidy.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('**') ? <Text key={i} style={{ fontWeight: '700' }}>{p.slice(2, -2)}</Text>
        : p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <Text key={i} style={{ fontStyle: 'italic' }}>{p.slice(1, -1)}</Text>
        : <Fragment key={i}>{p}</Fragment>,
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  mark: { minWidth: 14 },
});
