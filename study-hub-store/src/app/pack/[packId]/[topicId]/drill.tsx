import { router, Stack, useLocalSearchParams } from 'expo-router';
/* eslint-disable react-hooks/refs -- the double-tap lock is only read in tap handlers, never while rendering */
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Bar, Button, Card, Screen } from '@/components/ui';
import { PACKS, getTopic, isQuestion } from '@/content/library';
import type { Question } from '@/content/types';
import { useTheme } from '@/hooks/use-theme';
import { checkFib, shuffle, shuffledOptions } from '@/lib/quiz';
import { useStore } from '@/state/store';

const ROUND = 10;

type Prepared = Question & { shown?: { options: string[]; answer: number } };

export default function DrillScreen() {
  const { packId, topicId } = useLocalSearchParams<{ packId: string; topicId: string }>();
  const { topic } = getTopic(packId, topicId);
  const { record, items: stats, ready } = useStore();
  const [round, setRound] = useState(0);

  // Weakest questions first, then random. Re-built each round.
  const questions = useMemo<Prepared[]>(() => {
    const qs = (topic?.items ?? []).filter(isQuestion);
    const ranked = shuffle(qs).sort((a, b) => (stats[a.id]?.right ?? 0) - (stats[b.id]?.right ?? 0));
    return ranked.slice(0, ROUND).map((q) => (q.type === 'mc' ? { ...q, shown: shuffledOptions(q.options, q.answer) } : q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic, round, ready]);

  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const lock = useRef('');
  const [result, setResult] = useState<null | boolean>(null);
  const [picked, setPicked] = useState<number | boolean | null>(null);
  const [text, setText] = useState('');

  if (!topic) return <Screen><ThemedText>That topic isn’t available.</ThemedText></Screen>;
  // Shuffling is random, so wait for the client (keeps static web HTML in sync).
  if (!ready) return <Screen><ThemedText themeColor="textSecondary">Loading…</ThemedText></Screen>;

  if (i >= questions.length) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Round done' }} />
        <Card>
          <ThemedText type="subtitle">{score} / {questions.length}</ThemedText>
          <ThemedText themeColor="textSecondary">{score === questions.length ? 'Perfect round.' : 'The ones you missed come back first next round.'}</ThemedText>
          <Button title="Another round" onPress={() => { setRound((r) => r + 1); setI(0); setScore(0); setResult(null); setPicked(null); setText(''); }} />
          <Button kind="secondary" title="Back to topic" onPress={() => router.back()} />
        </Card>
      </Screen>
    );
  }

  const q = questions[i];
  const answer = (correct: boolean, choice: number | boolean | null) => {
    if (result !== null || lock.current === `${round}:${i}`) return; // a fast double-tap must count once
    lock.current = `${round}:${i}`;
    setPicked(choice);
    setResult(correct);
    if (correct) setScore((s) => s + 1);
    record(q.id, correct);
  };
  const next = () => { setI((n) => n + 1); setResult(null); setPicked(null); setText(''); };

  return (
    <Screen>
      <Stack.Screen options={{ title: `${i + 1} of ${questions.length}` }} />
      <Bar value={i / questions.length} />
      <Card>
        <ThemedText type="small" themeColor="textSecondary">{q.difficulty === 'exam' ? 'Exam-ready' : q.difficulty === 'standard' ? 'Standard' : 'Starter'}</ThemedText>
        <ThemedText style={{ fontSize: 18, lineHeight: 26 }}>{q.q}</ThemedText>
      </Card>

      {q.type === 'mc' && q.shown ? q.shown.options.map((o, idx) => (
        <Choice key={idx} label={o} state={result === null ? 'idle' : idx === q.shown!.answer ? 'right' : idx === picked ? 'wrong' : 'idle'} onPress={() => answer(idx === q.shown!.answer, idx)} />
      )) : null}

      {q.type === 'tf' ? [true, false].map((v) => (
        <Choice key={String(v)} label={v ? 'True' : 'False'} state={result === null ? 'idle' : v === q.answer ? 'right' : v === picked ? 'wrong' : 'idle'} onPress={() => answer(v === q.answer, v)} />
      )) : null}

      {q.type === 'fib' ? (
        <View style={{ gap: 8 }}>
          <FibInput value={text} onChange={setText} disabled={result !== null} onSubmit={() => answer(checkFib(q, text), null)} />
          {result === null ? <Button title="Check" disabled={!text.trim()} onPress={() => answer(checkFib(q, text), null)} /> : null}
        </View>
      ) : null}

      {result !== null ? (
        <Card>
          <ThemedText type="smallBold">{result ? 'Correct' : 'Not quite'}</ThemedText>
          {!result ? <ThemedText type="small">Answer: {answerText(q)}</ThemedText> : null}
          {q.explain ? <ThemedText type="small" themeColor="textSecondary">{q.explain}</ThemedText> : null}
          <Button title={i + 1 === questions.length ? 'See results' : 'Next'} onPress={next} />
        </Card>
      ) : null}
    </Screen>
  );
}

function answerText(q: Prepared) {
  if (q.type === 'mc') return q.options[q.answer];
  if (q.type === 'tf') return q.answer ? 'True' : 'False';
  return q.accept.join(' or ');
}

function Choice({ label, state, onPress }: { label: string; state: 'idle' | 'right' | 'wrong'; onPress: () => void }) {
  const c = useTheme();
  const border = state === 'right' ? c.success : state === 'wrong' ? c.danger : c.border;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: state !== 'idle' }} onPress={onPress}
      style={({ pressed }) => [styles.choice, { borderColor: border, backgroundColor: c.backgroundElement, borderWidth: state === 'idle' ? 1 : 2 }, pressed && { opacity: 0.7 }]}>
      <ThemedText style={{ flex: 1 }}>{label}</ThemedText>
      {state === 'right' ? <ThemedText style={{ color: c.success }}>✓</ThemedText> : state === 'wrong' ? <ThemedText style={{ color: c.danger }}>✗</ThemedText> : null}
    </Pressable>
  );
}

function FibInput({ value, onChange, onSubmit, disabled }: { value: string; onChange: (s: string) => void; onSubmit: () => void; disabled: boolean }) {
  const c = useTheme();
  return (
    <TextInput value={value} onChangeText={onChange} onSubmitEditing={() => value.trim() && onSubmit()} editable={!disabled}
      placeholder="Type your answer" placeholderTextColor={c.textSecondary} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Your answer"
      style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.backgroundElement }]} />
  );
}

const styles = StyleSheet.create({
  choice: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, padding: 14, minHeight: 52, gap: 8 },
  input: { borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 17, minHeight: 52 },
});

export function generateStaticParams() {
  return PACKS.flatMap((p) => p.topics.map((t) => ({ packId: p.packId, topicId: t.id })));
}
