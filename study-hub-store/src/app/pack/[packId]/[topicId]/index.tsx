import { Stack, useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Card, RowLink, Screen } from '@/components/ui';
import { PACKS, getTopic, isQuestion } from '@/content/library';

export default function TopicScreen() {
  const { packId, topicId } = useLocalSearchParams<{ packId: string; topicId: string }>();
  const { pack, topic } = getTopic(packId, topicId);
  if (!pack || !topic) return <Screen><ThemedText>That topic isn’t available.</ThemedText></Screen>;
  const q = topic.items.filter(isQuestion).length;
  const cards = topic.items.length - q;
  const base = `/pack/${pack.packId}/${topic.id}` as const;
  return (
    <Screen>
      <Stack.Screen options={{ title: topic.title }} />
      {topic.lecture ? <RowLink href={`${base}/learn`} title="Learn" subtitle="Lesson and outline" /> : null}
      {q ? <RowLink href={`${base}/drill`} title="Drill" subtitle={`${q} questions, mixed order`} /> : null}
      {cards ? <RowLink href={`${base}/cards`} title="Flashcards" subtitle={`${cards} cards`} /> : null}
      {topic.mistakes_md ? (
        <Card>
          <ThemedText type="smallBold">How students slip up</ThemedText>
          <ThemedText type="small">{topic.mistakes_md}</ThemedText>
        </Card>
      ) : null}
    </Screen>
  );
}

export function generateStaticParams() {
  return PACKS.flatMap((p) => p.topics.map((t) => ({ packId: p.packId, topicId: t.id })));
}
