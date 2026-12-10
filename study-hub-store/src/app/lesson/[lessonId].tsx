import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { LessonQuiz } from '@/components/lesson-quiz';
import { Markdown } from '@/components/markdown';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Loading, Screen, SectionTitle } from '@/components/ui';
import { getTopic } from '@/content/library';
import { useTheme } from '@/hooks/use-theme';
import { api, messageFor, type Lesson } from '@/lib/api';
import { useAccount } from '@/state/account';
import { refreshClasses } from '@/state/classes';

export default function LessonScreen() {
  const c = useTheme();
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const { token } = useAccount();
  const [loaded, setLesson] = useState<Lesson | null>(null);
  const lesson = loaded && loaded.id === lessonId ? loaded : null;
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token || !lessonId) return;
    api.lesson(token, lessonId).then((r) => { setLesson(r.lesson); setMsg(''); }).catch((e) => setMsg(messageFor(e)));
  }, [token, lessonId]);

  const complete = async (thenNext: boolean) => {
    if (!lesson || !token) return;
    setBusy(true);
    try {
      if (!lesson.done) { await api.complete(token, lesson.id); refreshClasses(); }
      setLesson({ ...lesson, done: true });
      if (thenNext && lesson.nextId) router.replace(`/lesson/${lesson.nextId}`);
    } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };

  const practice = lesson?.packId && lesson.topicId && getTopic(lesson.packId, lesson.topicId).topic ? `/pack/${lesson.packId}/${lesson.topicId}` : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />
      {msg && !lesson ? <Empty icon="alert-circle" title="Couldn’t open this lesson" sub={msg} /> : null}
      {!lesson && !msg ? <Loading /> : null}
      {lesson ? (
        <>
          <ThemedText type="subtitle" style={{ fontSize: 24, lineHeight: 30 }} testID="lesson-title">{lesson.title}</ThemedText>
          {lesson.bodyMd ? <Card><Markdown text={lesson.bodyMd} /></Card> : null}
          {lesson.items?.length ? (<><SectionTitle>Practice</SectionTitle><LessonQuiz key={lesson.id} items={lesson.items} scope={lesson.id} /></>) : null}
          {practice ? <Button kind="secondary" icon="barbell" title="Drill this topic" onPress={() => router.push(practice as never)} /> : null}
          <SectionTitle>Finish</SectionTitle>
          {lesson.done ? <Card><ThemedText testID="lesson-done" style={{ color: c.success }}>✓ Lesson complete</ThemedText></Card> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {lesson.prevId ? <View style={{ flex: 1 }}><Button kind="secondary" icon="arrow-back" title="Back" onPress={() => router.replace(`/lesson/${lesson.prevId}`)} /></View> : null}
            <View style={{ flex: 2 }}>
              {lesson.nextId ? (
                <Button testID="complete-next" icon="arrow-forward" title={lesson.done ? 'Next lesson' : 'Done · next lesson'} onPress={() => complete(true)} busy={busy} />
              ) : !lesson.done ? (
                <Button testID="complete-lesson" icon="checkmark-done" title="Mark lesson complete" onPress={() => complete(false)} busy={busy} />
              ) : (
                <Button kind="secondary" title="Back to class" onPress={() => router.replace(`/classes/${lesson.classId}`)} />
              )}
            </View>
          </View>
          {msg ? <ThemedText type="small" style={{ color: c.danger }}>{msg}</ThemedText> : null}
        </>
      ) : null}
    </Screen>
  );
}
