import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { LessonItem } from '@/lib/api';
import { useStore } from '@/state/store';

// Practice questions that come with a server-hosted lesson (e.g. a private
// class). Answers count toward the signed-in account's progress like drills.
export function LessonQuiz({ items }: { items: LessonItem[] }) {
  const c = useTheme();
  const { record } = useStore();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | boolean | null>(null);
  const [score, setScore] = useState(0);
  if (!items.length) return null;
  if (i >= items.length) {
    return (
      <Card>
        <ThemedText type="smallBold">Score: {score} / {items.length}</ThemedText>
        <Button title="Practice again" onPress={() => { setI(0); setScore(0); setPicked(null); }} />
      </Card>
    );
  }
  const q = items[i];
  const choices: { label: string; value: number | boolean }[] =
    q.type === 'tf' ? [{ label: 'True', value: true }, { label: 'False', value: false }] : (q.options ?? []).map((o, n) => ({ label: o, value: n }));
  const answer = (v: number | boolean) => {
    if (picked !== null) return;
    setPicked(v);
    const ok = v === q.answer;
    if (ok) setScore((s) => s + 1);
    record(q.id, ok);
  };
  return (
    <Card>
      <ThemedText type="small" themeColor="textSecondary">Question {i + 1} of {items.length}</ThemedText>
      <ThemedText type="smallBold" style={{ fontSize: 16 }}>{q.q}</ThemedText>
      <View style={{ gap: 8 }}>
        {choices.map((ch) => {
          const right = picked !== null && ch.value === q.answer;
          const wrong = picked !== null && ch.value === picked && ch.value !== q.answer;
          return (
            <Pressable key={String(ch.value)} accessibilityRole="button" onPress={() => answer(ch.value)}
              style={[styles.choice, { borderColor: right ? c.success : wrong ? c.danger : c.border, backgroundColor: c.background }]}>
              <ThemedText>{ch.label}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      {picked !== null ? (
        <>
          <ThemedText type="small" style={{ color: picked === q.answer ? c.success : c.danger }}>{picked === q.answer ? 'Correct' : 'Not quite'}</ThemedText>
          {q.explain ? <ThemedText type="small" themeColor="textSecondary">{q.explain}</ThemedText> : null}
          <Button title={i + 1 === items.length ? 'See score' : 'Next'} onPress={() => { setI(i + 1); setPicked(null); }} />
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  choice: { borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: 14, justifyContent: 'center' },
});
