import { Stack, useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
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
          <ThemedText type="smallBold">Outline</ThemedText>
          {topic.lecture.outline.map((o, i) => <ThemedText key={i} type="small">• {o}</ThemedText>)}
        </Card>
      ) : null}
      {topic.lecture.body_md ? <ThemedText>{topic.lecture.body_md}</ThemedText> : null}
    </Screen>
  );
}

export function generateStaticParams() {
  return PACKS.flatMap((p) => p.topics.map((t) => ({ packId: p.packId, topicId: t.id })));
}
