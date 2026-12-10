import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Bar, Card, RowLink, Screen } from '@/components/ui';
import { api, messageFor, type LessonRow } from '@/lib/api';
import { useAccount } from '@/state/account';

export default function ClassScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { token } = useAccount();
  const [title, setTitle] = useState('');
  const [lessons, setLessons] = useState<LessonRow[] | null>(null);
  const [msg, setMsg] = useState('');

  useFocusEffect(useCallback(() => {
    if (!token || !classId) return;
    api.classDetail(token, classId).then((r) => { setTitle(r.class.title); setLessons(r.lessons); }).catch((e) => setMsg(messageFor(e)));
  }, [token, classId]));

  const done = lessons?.filter((l) => l.done).length ?? 0;
  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      {msg ? <Card><ThemedText>{msg}</ThemedText></Card> : null}
      {lessons ? (
        <Card>
          <ThemedText type="smallBold">{done} of {lessons.length} lessons done</ThemedText>
          <Bar value={lessons.length ? done / lessons.length : 0} />
        </Card>
      ) : null}
      {lessons?.map((l) => (
        <RowLink key={l.id} href={`/lesson/${l.id}`} title={`${l.position}. ${l.title}`} right={l.done ? '✓' : undefined} />
      ))}
    </Screen>
  );
}
