import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Bar, Button, Card, Screen } from '@/components/ui';
import { PACKS, getTopic } from '@/content/library';
import type { CardItem } from '@/content/types';
import { useTheme } from '@/hooks/use-theme';
import { shuffle } from '@/lib/quiz';
import { useStore } from '@/state/store';

export default function CardsScreen() {
  const { packId, topicId } = useLocalSearchParams<{ packId: string; topicId: string }>();
  const { topic } = getTopic(packId, topicId);
  const { record, ready } = useStore();
  const c = useTheme();
  const [pass, setPass] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `pass` reshuffles the deck
  const deck = useMemo(() => shuffle((topic?.items ?? []).filter((i): i is CardItem => i.type === 'card')), [topic, pass, ready]);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);

  if (!ready) return <Screen><ThemedText themeColor="textSecondary">Loading…</ThemedText></Screen>;
  if (!topic || !deck.length) return <Screen><ThemedText>No flashcards here yet.</ThemedText></Screen>;
  if (i >= deck.length) {
    return (
      <Screen>
        <Card>
          <ThemedText type="subtitle">{known} / {deck.length} known</ThemedText>
          <Button title="Go again" onPress={() => { setPass((p) => p + 1); setI(0); setKnown(0); setFlipped(false); }} />
        </Card>
      </Screen>
    );
  }
  const card = deck[i];
  const mark = (k: boolean) => { record(card.id, k); if (k) setKnown((n) => n + 1); setFlipped(false); setI((n) => n + 1); };

  return (
    <Screen>
      <Stack.Screen options={{ title: `Card ${i + 1} of ${deck.length}` }} />
      <Bar value={i / deck.length} />
      <Pressable accessibilityRole="button" accessibilityHint="Flips the card" onPress={() => setFlipped((f) => !f)}
        style={[styles.card, { backgroundColor: c.backgroundElement, borderColor: c.border }]}>
        <ThemedText type="small" themeColor="textSecondary">{flipped ? 'Answer' : 'Tap to flip'}</ThemedText>
        <ThemedText style={{ fontSize: flipped ? 18 : 24, lineHeight: flipped ? 26 : 32, textAlign: 'center', fontWeight: '600' }}>{flipped ? card.back : card.front}</ThemedText>
      </Pressable>
      {flipped ? (
        <View style={styles.row}>
          <View style={{ flex: 1 }}><Button kind="secondary" title="Still learning" onPress={() => mark(false)} /></View>
          <View style={{ flex: 1 }}><Button title="Knew it" onPress={() => mark(true)} /></View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 240, borderWidth: 1, borderRadius: 18, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
});

export function generateStaticParams() {
  return PACKS.flatMap((p) => p.topics.map((t) => ({ packId: p.packId, topicId: t.id })));
}
