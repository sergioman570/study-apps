import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Markdown } from '@/components/markdown';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen, SectionTitle } from '@/components/ui';
import type { Exam } from '@/content/types';
import { useTheme } from '@/hooks/use-theme';
import { shuffledOptions } from '@/lib/quiz';
import { useStore } from '@/state/store';

type Self = 'full' | 'half' | 'none';

export function MockExam({ exam, title }: { exam: Exam; title: string }) {
  const { ready, record } = useStore();
  const c = useTheme();
  const mc = useMemo(() => exam.mc.map((q) => ({ ...q, shown: shuffledOptions(q.options, q.answer) })), [exam, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const [pick, setPick] = useState<Record<string, number | boolean>>({});
  const [self, setSelf] = useState<Record<number, Self>>({});
  const [done, setDone] = useState(false);
  const writtenTotal = exam.written.reduce((s, w) => s + (w.marks ?? 0), 0);
  const total = exam.mc.length + exam.tf.length + writtenTotal;

  if (!ready) return <Screen><ThemedText themeColor="textSecondary">Loading…</ThemedText></Screen>;

  const autoScore = mc.filter((q) => pick[q.id] === q.shown.answer).length + exam.tf.filter((q) => pick[q.id] === q.answer).length;
  const writtenScore = exam.written.reduce((s, w) => s + (self[w.n] === 'full' ? w.marks ?? 0 : self[w.n] === 'half' ? (w.marks ?? 0) / 2 : 0), 0);
  const answered = Object.keys(pick).length;

  const submit = () => {
    for (const q of mc) if (q.id in pick) record(q.id, pick[q.id] === q.shown.answer);
    for (const q of exam.tf) if (q.id in pick) record(q.id, pick[q.id] === q.answer);
    setDone(true);
  };

  const opt = (id: string, value: number | boolean, label: string, right: boolean) => {
    const chosen = pick[id] === value;
    const border = done ? (right ? c.success : chosen ? c.danger : c.border) : chosen ? c.accent : c.border;
    return (
      <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked: chosen }} disabled={done}
        onPress={() => setPick((p) => ({ ...p, [id]: value }))}
        style={[styles.opt, { borderColor: border, borderWidth: chosen || (done && right) ? 2 : 1, backgroundColor: c.backgroundElement }]}>
        <ThemedText type="small">{label}</ThemedText>
      </Pressable>
    );
  };

  return (
    <Screen>
      <Card>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{exam.mc.length} multiple choice · {exam.tf.length} true/false · {exam.written.length} written · {total} marks. Choice questions mark themselves; you mark the written ones against the scheme.</ThemedText>
      </Card>
      {done ? (
        <Card>
          <ThemedText type="subtitle">{autoScore + writtenScore} / {total}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">Choice: {autoScore}/{exam.mc.length + exam.tf.length} · Written (self-marked): {writtenScore}/{writtenTotal}</ThemedText>
          {exam.grading_md ? <Markdown text={exam.grading_md} small /> : null}
        </Card>
      ) : null}

      <SectionTitle>Multiple choice</SectionTitle>
      {mc.map((q) => (
        <Card key={q.id}>
          <ThemedText>{q.n}. {q.q}</ThemedText>
          {q.shown.options.map((o, i) => opt(q.id, i, o, i === q.shown.answer))}
        </Card>
      ))}
      <SectionTitle>True or false</SectionTitle>
      {exam.tf.map((q) => (
        <Card key={q.id}>
          <ThemedText>{q.n}. {q.q}</ThemedText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>{opt(q.id, true, 'True', q.answer === true)}</View>
            <View style={{ flex: 1 }}>{opt(q.id, false, 'False', q.answer === false)}</View>
          </View>
          {done && q.explain ? <ThemedText type="small" themeColor="textSecondary">{q.explain}</ThemedText> : null}
        </Card>
      ))}
      <SectionTitle>Written</SectionTitle>
      {exam.written.map((w) => (
        <Card key={w.n}>
          <Markdown text={`${w.n}. ${w.q}`} />
          {done ? (
            <>
              <ThemedText type="smallBold">Marking scheme</ThemedText>
              <Markdown text={w.key} small />
              <ThemedText type="small" themeColor="textSecondary">How did you do?</ThemedText>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(['full', 'half', 'none'] as Self[]).map((s) => (
                  <View key={s} style={{ flex: 1 }}>
                    <Button kind={self[w.n] === s ? 'primary' : 'secondary'} title={s === 'full' ? 'All of it' : s === 'half' ? 'About half' : 'Missed it'} onPress={() => setSelf((x) => ({ ...x, [w.n]: s }))} />
                  </View>
                ))}
              </View>
            </>
          ) : <ThemedText type="small" themeColor="textSecondary">Plan your answer on paper. The marking scheme shows after you submit.</ThemedText>}
        </Card>
      ))}
      {!done ? <Button title={`Submit (${answered}/${exam.mc.length + exam.tf.length} answered)`} onPress={submit} /> : (
        <Button kind="secondary" title="Start over" onPress={() => { setPick({}); setSelf({}); setDone(false); }} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  opt: { borderRadius: 10, padding: 12, minHeight: 44, justifyContent: 'center' },
});
