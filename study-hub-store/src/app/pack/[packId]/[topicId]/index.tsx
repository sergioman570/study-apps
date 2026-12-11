import { Stack, useLocalSearchParams } from 'expo-router';

import { Markdown } from '@/components/markdown';
import { ThemedText } from '@/components/themed-text';
import { Card, RowLink, Screen } from '@/components/ui';
import { PACKS, getTopic, isQuestion } from '@/content/library';
import { LEVEL_LABEL } from '@/content/types';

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
      {topic.level ? <ThemedText type="small" themeColor="textSecondary">{pack.subject} · {LEVEL_LABEL[topic.level]}</ThemedText> : null}
      {topic.lecture ? <RowLink href={`${base}/learn`} icon="book" tone="blue" title="1. Learn" subtitle={`Lesson, outline${topic.check?.length ? ` and ${topic.check.length}-question check` : ''}`} /> : null}
      {q ? <RowLink href={`${base}/drill`} icon="flash" tone="amber" title="2. Drill" subtitle={`${q} questions, 10 per round`} /> : null}
      {cards ? <RowLink href={`${base}/cards`} icon="albums" tone="pink" title="3. Flashcards" subtitle={`${cards} cards`} /> : null}
      {topic.assignment?.length ? <RowLink href={`${base}/practice`} icon="create" tone="green" title="4. Practice questions" subtitle={`${topic.assignment.length} written questions with worked answers`} /> : null}
      {topic.mistakes_md ? (
        <Card>
          <ThemedText type="smallBold">How students slip up</ThemedText>
          <Markdown text={topic.mistakes_md} small />
        </Card>
      ) : null}
      {topic.overview_md ? (
        <Card>
          <ThemedText type="smallBold">What you’ll learn</ThemedText>
          <Markdown text={topic.overview_md} small />
        </Card>
      ) : null}
    </Screen>
  );
}

export function generateStaticParams() {
  return PACKS.flatMap((p) => p.topics.map((t) => ({ packId: p.packId, topicId: t.id })));
}
