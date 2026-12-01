import { Stack, useLocalSearchParams } from 'expo-router';

import { Markdown } from '@/components/markdown';
import { SelfCheckList } from '@/components/self-check';
import { ThemedText } from '@/components/themed-text';
import { Card, Screen, SectionTitle } from '@/components/ui';
import { PACKS, getTopic } from '@/content/library';

export default function LearnScreen() {
  const { packId, topicId } = useLocalSearchParams<{ packId: string; topicId: string }>();
  const { topic } = getTopic(packId, topicId);
  if (!topic?.lecture) return <Screen><ThemedText>No lesson for this topic yet.</ThemedText></Screen>;
  return (
    <Screen>
      <Stack.Screen options={{ title: topic.title }} />
      {topic.lecture.outline?.length ? (
        <Card>
          <ThemedText type="smallBold">In short</ThemedText>
          <Markdown text={topic.lecture.outline.map((o) => `- ${o}`).join('\n')} small />
        </Card>
      ) : null}
      <SectionTitle>Lesson</SectionTitle>
      {topic.lecture.body_md ? <Markdown text={topic.lecture.body_md} /> : null}
      {topic.check?.length ? (
        <>
          <SectionTitle>Quick check</SectionTitle>
          <SelfCheckList items={topic.check} label="Check" />
        </>
      ) : null}
    </Screen>
  );
}

export function generateStaticParams() {
  return PACKS.flatMap((p) => p.topics.map((t) => ({ packId: p.packId, topicId: t.id })));
}
