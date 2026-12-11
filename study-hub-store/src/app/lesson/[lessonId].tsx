import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { LessonQuiz, type HelpMode } from '@/components/lesson-quiz';
import { Markdown } from '@/components/markdown';
import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Chip, Empty, Loading, RowLink, Screen, SectionTitle } from '@/components/ui';
import { getTopic } from '@/content/library';
import { useTheme } from '@/hooks/use-theme';
import { api, messageFor, type Lesson } from '@/lib/api';
import { nextMock, offline, splitMeta } from '@/lib/offline';
import { useAccount } from '@/state/account';
import { refreshClasses } from '@/state/classes';

type Score = { right: number; total: number; timed: boolean; at: number };

export default function LessonScreen() {
  const c = useTheme();
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const { token } = useAccount();
  const [loaded, setLesson] = useState<Lesson | null>(null);
  const lesson = loaded && loaded.id === lessonId ? loaded : null;
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [trialPick, setTrialPick] = useState<{ id: string; on: boolean } | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [history, setHistory] = useState<Score[]>([]);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!token || !lessonId) return;
    let live = true;
    api.lesson(token, lessonId)
      .then((r) => { if (!live) return; setLesson(r.lesson); setMsg(''); setFromCache(false); offline.saveLesson(r.lesson); })
      .catch(async (e) => {
        const cached = await offline.lesson(lessonId);
        if (!live) return;
        if (cached && ![401, 403, 404].includes(e?.status)) { setLesson(cached); setFromCache(true); setMsg(''); }
        else setMsg(messageFor(e));
      });
    offline.markSeen(lessonId).then(offline.seen).then((s) => live && setSeen(s));
    offline.scores().then((s) => live && setHistory(s[lessonId] ?? []));
    return () => { live = false; };
  }, [token, lessonId]);

  const { meta, body } = splitMeta(lesson?.bodyMd ?? '');
  const set = meta.quizSet;
  const trial = trialPick?.id === lessonId ? trialPick.on : !!meta.timer?.auto;

  const onDone = useCallback((right: number, graded: number) => {
    if (!lessonId || !graded) return;
    offline.addScore(lessonId, right, graded, trial).then(offline.scores).then((s) => setHistory(s[lessonId] ?? []));
  }, [lessonId, trial]);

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
  const help: HelpMode = set?.role === 'real' ? 'never' : set?.role === 'help' ? 'always' : 'hint';
  const mock = set && lesson ? nextMock(set, lesson.id, seen) : null;
  const go = (id: string | null | undefined) => id && router.replace(`/lesson/${id}` as Href);
  const best = history.length ? history.reduce((b, s) => (s.right / s.total > b.right / b.total ? s : b)) : null;
  const badgeTone = meta.badge === 'REAL' ? 'danger' : meta.badge === 'HELP' ? 'success' : meta.badge === 'MOCK' ? 'accent' : 'warn';

  const anotherMock = mock ? (
    <View style={{ gap: 6 }}>
      <Button testID="another-mock" icon="shuffle" title="Practice another mock" onPress={() => go(mock)} />
      {set?.real ? <ThemedText type="small" themeColor="textSecondary">Based on: {set.title} — REAL</ThemedText> : null}
    </View>
  ) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />
      {msg && !lesson ? <Empty icon="alert-circle" title="Couldn’t open this lesson" sub={msg} /> : null}
      {!lesson && !msg ? <Loading /> : null}
      {lesson ? (
        <>
          {meta.badge ? (
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }} testID="lesson-badge">
              <Badge text={meta.badge === 'REAL' ? 'REAL · exact copy' : meta.badge === 'HELP' ? 'HELP MODE' : meta.badge === 'MOCK' ? `MOCK${set?.version ? ` v${set.version}` : ''}` : meta.badge === 'START' ? 'START HERE' : 'EXAM PREP · private'} tone={badgeTone} />
              {fromCache ? <Badge text="OFFLINE COPY" tone="warn" /> : null}
            </View>
          ) : fromCache ? <Badge text="OFFLINE COPY" tone="warn" /> : null}
          <ThemedText type="subtitle" style={{ fontSize: 24, lineHeight: 30 }} testID="lesson-title">{lesson.title}</ThemedText>

          {set ? (
            <Card>
              <ThemedText type="small" themeColor="textSecondary">{set.title}{set.count ? ` · ${set.count} questions` : ''}</ThemedText>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }} testID="quiz-modes">
                <Chip testID="mode-real" label="Real" on={set.role === 'real'} onPress={() => set.role !== 'real' && go(set.real)} />
                <Chip testID="mode-help" label="Help mode" on={set.role === 'help'} onPress={() => set.role !== 'help' && go(set.help)} />
                <Chip testID="mode-mock" label={set.role === 'mock' ? `Mock v${set.version ?? ''}` : 'Mock'} on={set.role === 'mock'} onPress={() => set.role !== 'mock' && go(mock)} />
              </View>
              {set.role === 'mock' && set.real ? <ThemedText type="small" themeColor="textSecondary" testID="based-on">Based on: {set.title} — REAL (each question says which one it copies)</ThemedText> : null}
            </Card>
          ) : null}

          {meta.links?.length ? (
            <>
              <SectionTitle>Your path</SectionTitle>
              {meta.links.map((l, n) => (
                <RowLink key={l.id} testID={`path-${n}`} href={`/lesson/${l.id}` as Href} kicker={`Step ${n + 1}`} title={l.title} subtitle={l.note} icon={n === 0 ? 'flag' : 'chevron-forward-circle'} tone={n === 0 ? 'green' : 'indigo'} />
              ))}
            </>
          ) : null}

          {body.trim() ? <Card><Markdown text={body} /></Card> : null}

          {lesson.items?.length ? (
            <>
              <SectionTitle action={meta.timer ? <Chip testID="time-trial" label={trial ? `⏱ ${meta.timer.perItem}s each` : 'Time trial'} on={trial} onPress={() => { setTrialPick({ id: lessonId ?? '', on: !trial }); setRound((r) => r + 1); }} /> : undefined}>
                {meta.game === 'spot_the_mistake' ? 'Game: spot the mistake' : trial ? 'Time trial' : 'Practice'}
              </SectionTitle>
              {best ? <ThemedText type="small" themeColor="textSecondary" testID="best-score">Best: {best.right}/{best.total} ({Math.round((best.right / best.total) * 100)}%) · {history.length} attempt{history.length === 1 ? '' : 's'}{meta.timer?.goal ? ` · goal ${meta.timer.goal}%` : ''}</ThemedText> : null}
              <LessonQuiz key={`${lesson.id}-${round}`} items={lesson.items} scope={lesson.id} help={help} perItem={trial ? meta.timer?.perItem ?? 90 : null} onDone={onDone} doneExtra={anotherMock} />
            </>
          ) : null}
          {set && !lesson.items?.length ? anotherMock : null}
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
