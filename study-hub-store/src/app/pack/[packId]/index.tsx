import { Stack, useLocalSearchParams } from 'expo-router';

import { AdSlot } from '@/components/ad-slot';
import { ThemedText } from '@/components/themed-text';
import { Card, RowLink, Screen, SectionTitle } from '@/components/ui';
import { PACKS, getPack, isQuestion } from '@/content/library';
import { LEVEL_LABEL } from '@/content/types';
import { mastery, useStore } from '@/state/store';

export default function PackScreen() {
  const { packId } = useLocalSearchParams<{ packId: string }>();
  const pack = getPack(packId);
  const { items } = useStore();
  if (!pack) return <Screen><ThemedText>That subject isn’t available.</ThemedText></Screen>;
  return (
    <Screen>
      <Stack.Screen options={{ title: `${pack.subject} · ${LEVEL_LABEL[pack.level]}` }} />
      <SectionTitle>Topics</SectionTitle>
      {pack.topics.map((t, n) => {
        const ids = t.items.filter(isQuestion).map((i) => i.id);
        return (
          <RowLink key={t.id} href={`/pack/${pack.packId}/${t.id}`} title={`${n + 1}. ${t.title}`} subtitle={`${t.items.length} items`} right={`${Math.round(mastery(items, ids) * 100)}%`} />
        );
      })}
      {pack.extras?.glossary?.length ? (
        <Card>
          <ThemedText type="smallBold">Glossary</ThemedText>
          {pack.extras.glossary.map((g) => (
            <ThemedText key={g.term} type="small"><ThemedText type="smallBold">{g.term}</ThemedText>: {g.def}</ThemedText>
          ))}
        </Card>
      ) : null}
      <AdSlot />
    </Screen>
  );
}

export function generateStaticParams() {
  return PACKS.map((p) => ({ packId: p.packId }));
}
