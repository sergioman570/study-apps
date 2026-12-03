import { Stack, useLocalSearchParams } from 'expo-router';

import { SelfCheckList } from '@/components/self-check';
import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui';
import { PACKS, getTopic } from '@/content/library';

export default function PracticeScreen() {
  const { packId, topicId } = useLocalSearchParams<{ packId: string; topicId: string }>();
  const { topic } = getTopic(packId, topicId);
  if (!topic?.assignment?.length) return <Screen><ThemedText>No practice questions here yet.</ThemedText></Screen>;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Practice questions' }} />
      <ThemedText type="small" themeColor="textSecondary">Write or say your answer first, then check it against the worked answer.</ThemedText>
      <SelfCheckList items={topic.assignment} />
    </Screen>
  );
}

export function generateStaticParams() {
  return PACKS.flatMap((p) => p.topics.map((t) => ({ packId: p.packId, topicId: t.id })));
}
