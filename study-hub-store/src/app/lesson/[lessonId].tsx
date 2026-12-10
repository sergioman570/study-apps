import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { LessonQuiz } from '@/components/lesson-quiz';
import { Markdown } from '@/components/markdown';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen, SectionTitle } from '@/components/ui';
import { getTopic } from '@/content/library';
import { api, messageFor, type Lesson } from '@/lib/api';
import { useAccount } from '@/state/account';

export default function LessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const { token } = useAccount();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token || !lessonId) return;
    api.lesson(token, lessonId).then((r) => setLesson(r.lesson)).catch((e) => setMsg(messageFor(e)));
  }, [token, lessonId]);

  const complete = async () => {
    if (!lesson) return;
    setBusy(true);
    try { await api.complete(token!, lesson.id); setLesson({ ...lesson, done: true }); } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };

  const practice = lesson?.packId && lesson.topicId && getTopic(lesson.packId, lesson.topicId).topic ? `/pack/${lesson.packId}/${lesson.topicId}` : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: lesson?.title ?? '' }} />
      {msg ? <Card><ThemedText>{msg}</ThemedText></Card> : null}
      {lesson ? (
        <>
          <Markdown text={lesson.bodyMd} />
          {lesson.items?.length ? (<><SectionTitle>Practice</SectionTitle><LessonQuiz items={lesson.items} /></>) : null}
          <SectionTitle>Finish</SectionTitle>
          {lesson.done ? <Card><ThemedText testID="lesson-done">✓ Lesson complete</ThemedText></Card> : <Button testID="complete-lesson" title={busy ? 'Saving…' : 'Mark lesson complete'} onPress={complete} disabled={busy} />}
          {practice ? <Button kind="secondary" title="Practice this topic" onPress={() => router.push(practice as never)} /> : null}
        </>
      ) : !msg ? <ThemedText themeColor="textSecondary">Loading…</ThemedText> : null}
    </Screen>
  );
}
