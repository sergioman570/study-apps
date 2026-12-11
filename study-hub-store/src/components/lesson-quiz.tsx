import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Markdown } from '@/components/markdown';
import { ThemedText } from '@/components/themed-text';
import { Bar, Button, Card, Field } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { LessonItem } from '@/lib/api';
import { useStore } from '@/state/store';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Plays a server-hosted lesson's items one at a time: multiple choice, true/false,
 * pick-all, type-the-answer, reveal (open) and flashcards. Answers count toward the
 * signed-in account's progress. `scope` keeps item ids unique across lessons.
 */
/** help: 'never' = REAL quiz (exact copy, no help); 'always' = HELP mode (tap Help any time, opens itself on a wrong answer); 'hint' = hint before, explanation after. */
export type HelpMode = 'never' | 'always' | 'hint';

export function LessonQuiz({ items, scope, help = 'hint', perItem = null, onDone, doneExtra }: { items: LessonItem[]; scope: string; help?: HelpMode; perItem?: number | null; onDone?: (right: number, graded: number) => void; doneExtra?: ReactNode }) {
  const c = useTheme();
  const { record } = useStore();
  const [i, setI] = useState(0);
  const [score, setScore] = useState({ right: 0, graded: 0 });
  const [state, setState] = useState<{ picked?: number | boolean; multi?: number[]; typed?: string; shown?: boolean; result?: boolean; help?: boolean; timedOut?: boolean }>({});
  const [deadline, setDeadline] = useState(() => (perItem ? Date.now() + perItem * 1000 : 0));
  const [now, setNow] = useState(() => Date.now());
  const cards = useMemo(() => items.filter((x) => x.type === 'card').length, [items]);
  const reported = useRef(false);
  const q = items[i] as LessonItem | undefined;
  const key = q ? `${scope}/${q.id}` : '';
  const done = useRef('');
  const finish = (ok: boolean, graded = true) => {
    if (done.current === `${key}#${i}`) return; // a fast double-tap must count once
    done.current = `${key}#${i}`;
    setState((s) => ({ ...s, result: ok, shown: true, help: !ok && help === 'always' ? true : s.help }));
    if (graded) setScore((s) => ({ right: s.right + (ok ? 1 : 0), graded: s.graded + 1 }));
    record(key, ok);
  };
  const timed = !!perItem && !!q && q.type !== 'card' && q.type !== 'open';
  const answeredNow = !!state.shown && state.result !== undefined;
  // Time trial: one clock per question; running out counts as wrong.
  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; });
  useEffect(() => {
    if (!timed || answeredNow || !deadline) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= deadline) { clearInterval(t); setState((s) => ({ ...s, timedOut: true })); finishRef.current(false); }
    }, 250);
    return () => clearInterval(t);
  }, [timed, answeredNow, deadline]);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    if (i >= items.length && items.length && !reported.current) { reported.current = true; onDone?.(score.right, score.graded); }
  }, [i, items.length, onDone, score.right, score.graded]);
  if (!items.length || !q) {
    if (!items.length) return null;
    return (
      <Card accent>
        <ThemedText type="smallBold" style={{ fontSize: 18 }} testID="quiz-score">
          {score.graded ? `Score: ${score.right} / ${score.graded}${score.graded ? ` · ${Math.round((score.right / score.graded) * 100)}%` : ''}` : `Done: ${cards} cards reviewed`}
        </ThemedText>
        {score.graded ? <Bar value={score.right / score.graded} /> : null}
        <Button title="Go again" icon="refresh" onPress={() => { reported.current = false; done.current = ""; setI(0); setScore({ right: 0, graded: 0 }); setState({}); if (perItem) { const n = Date.now(); setNow(n); setDeadline(n + perItem * 1000); } }} />
        {doneExtra}
      </Card>
    );
  }

  const next = () => { setI(i + 1); setState({}); if (perItem) { const n = Date.now(); setNow(n); setDeadline(n + perItem * 1000); } };
  const answered = state.shown;

  const choice = (label: string, value: number | boolean, idx: number) => {
    const isAnswer = q.type === 'mc' ? value === q.answer : q.type === 'tf' ? value === q.answer : q.type === 'multi' ? q.answers.includes(idx) : false;
    const sel = q.type === 'multi' ? (state.multi ?? []).includes(idx) : state.picked === value;
    const col = answered ? (isAnswer ? c.success : sel ? c.danger : c.border) : sel ? c.accent : c.border;
    return (
      <Pressable key={`${idx}`} testID={`choice-${idx}`} accessibilityRole="button" accessibilityState={{ selected: sel }}
        onPress={() => {
          if (answered) return;
          if (q.type === 'multi') {
            setState((s) => ({ ...s, multi: sel ? (s.multi ?? []).filter((x) => x !== idx) : [...(s.multi ?? []), idx] }));
          } else {
            setState((s) => ({ ...s, picked: value }));
            finish(isAnswer);
          }
        }}
        style={[styles.choice, { borderColor: col, backgroundColor: answered && isAnswer ? c.success + '1a' : sel ? c.accentSoft : c.background }]}>
        <View style={[styles.letter, { borderColor: col }]}><ThemedText type="smallBold" style={{ fontSize: 12, color: col === c.border ? c.textSecondary : col }}>{q.type === 'tf' ? (value ? 'T' : 'F') : String.fromCharCode(65 + idx)}</ThemedText></View>
        <ThemedText style={{ flex: 1 }}>{label}</ThemedText>
        {answered && isAnswer ? <Ionicons name="checkmark-circle" size={20} color={c.success} /> : null}
      </Pressable>
    );
  };

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <ThemedText type="small" themeColor="textSecondary">{q.type === 'card' ? 'Flashcard' : 'Question'} {i + 1} of {items.length}</ThemedText>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          {timed ? <ThemedText testID="timer" type="smallBold" style={{ color: left <= 10 ? c.danger : c.accent }}>⏱ {left}s</ThemedText> : null}
          {score.graded ? <ThemedText type="smallBold" style={{ color: c.accent2 }}>{score.right}/{score.graded}</ThemedText> : null}
        </View>
      </View>
      <Bar value={i / items.length} height={4} />

      {q.type === 'card' ? (
        <>
          <Pressable testID="card-flip" accessibilityRole="button" onPress={() => setState((s) => ({ ...s, shown: !s.shown }))}
            style={[styles.flash, { borderColor: state.shown ? c.accent2 : c.accent, backgroundColor: state.shown ? c.accentSoft : c.background }]}>
            <ThemedText type="small" themeColor="textSecondary">{state.shown ? 'Answer' : 'Tap to flip'}</ThemedText>
            <Markdown text={state.shown ? q.back : q.front} />
          </Pressable>
          {state.shown ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button testID="card-again" kind="secondary" icon="refresh" title="Again" onPress={() => { record(key, false); next(); }} /></View>
              <View style={{ flex: 1 }}><Button testID="card-got" icon="checkmark" title="Got it" onPress={() => { record(key, true); next(); }} /></View>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <Markdown text={q.q} />
          {q.type === 'mc' || q.type === 'multi' ? <View style={{ gap: 8 }}>{q.options.map((o, n) => choice(o, n, n))}</View> : null}
          {q.type === 'tf' ? <View style={{ gap: 8 }}>{choice('True', true, 0)}{choice('False', false, 1)}</View> : null}
          {q.type === 'multi' && !answered ? (
            <Button testID="check" title="Check" onPress={() => { const sel = [...(state.multi ?? [])].sort(); const want = [...q.answers].sort(); finish(sel.length === want.length && sel.every((x, n) => x === want[n])); }} disabled={!(state.multi ?? []).length} />
          ) : null}
          {q.type === 'input' ? (
            <>
              <Field testID="answer-input" value={state.typed ?? ''} onChangeText={(t) => !answered && setState((s) => ({ ...s, typed: t }))} placeholder="Type your answer" autoCapitalize="none" autoCorrect={false}
                onSubmitEditing={() => !answered && finish(q.accept.some((a) => norm(a) === norm(state.typed ?? '')))} />
              {!answered ? <Button testID="check" title="Check" onPress={() => finish(q.accept.some((a) => norm(a) === norm(state.typed ?? '')))} disabled={!(state.typed ?? '').trim()} /> : null}
              {answered ? <ThemedText type="small" themeColor="textSecondary">Accepted: {q.accept.join(' · ')}</ThemedText> : null}
            </>
          ) : null}
          {q.type === 'open' ? (
            !answered ? <Button testID="reveal" kind="secondary" icon="eye" title="Show answer" onPress={() => setState((s) => ({ ...s, shown: true }))} /> : (
              <>
                <View style={[styles.reveal, { borderColor: c.accent2, backgroundColor: c.accentSoft }]}><Markdown text={q.answer} /></View>
                {state.result === undefined ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}><Button kind="secondary" title="I missed it" onPress={() => finish(false)} /></View>
                    <View style={{ flex: 1 }}><Button testID="knew-it" title="I knew it" onPress={() => finish(true)} /></View>
                  </View>
                ) : null}
              </>
            )
          ) : null}
          {!answered && q.type === 'mc' && help !== 'never' && (q.hint || q.help) ? (
            <Button testID="help-open" kind="ghost" icon="help-circle" title={state.help ? 'Hide help' : help === 'always' ? 'Help' : 'Hint'} onPress={() => setState((s) => ({ ...s, help: !s.help }))} />
          ) : null}
          {q.type === 'mc' && state.help && help !== 'never' ? (
            <View testID="help-panel" style={[styles.help, { borderColor: c.accent2, backgroundColor: c.accentSoft }]}>
              {answered && state.picked !== undefined && state.picked !== q.answer && q.wrong?.[q.options[state.picked as number]] ? (
                <View style={[styles.wrong, { borderColor: c.danger }]}>
                  <ThemedText type="smallBold" style={{ color: c.danger }}>Why “{q.options[state.picked as number]}” is wrong</ThemedText>
                  <Markdown small text={q.wrong[q.options[state.picked as number]]} />
                </View>
              ) : null}
              {!answered && q.hint ? <Markdown small text={`**Hint:** ${q.hint}`} /> : null}
              {help === 'always' && q.help && (answered || !q.hint) ? <Markdown small text={q.help} /> : null}
              {help === 'always' && q.help && !answered && q.hint ? <ThemedText type="small" themeColor="textSecondary">Answer first to see the full walkthrough, or get it wrong and it opens by itself.</ThemedText> : null}
              {answered && q.ref ? <Button kind="secondary" icon="book" title="Go to the lesson for this" onPress={() => router.push(`/lesson/${q.ref}` as Href)} /> : null}
            </View>
          ) : null}
          {answered && state.result !== undefined ? (
            <>
              <ThemedText type="smallBold" style={{ color: state.result ? c.success : c.danger }} testID="feedback">{state.timedOut ? 'Time’s up' : state.result ? 'Correct' : 'Not quite'}</ThemedText>
              {q.type === 'mc' && !state.result ? <ThemedText type="small">Answer: <ThemedText type="smallBold">{String.fromCharCode(65 + q.answer)}. {q.options[q.answer]}</ThemedText></ThemedText> : null}
              {'explain' in q && q.explain && help !== 'never' ? <Markdown text={q.explain} small /> : null}
              {q.type === 'mc' && help === 'hint' && !state.result && q.help && !state.help ? <Button kind="ghost" icon="help-circle" title="Show full help" onPress={() => setState((s) => ({ ...s, help: true }))} /> : null}
              <Button testID="next" title={i + 1 === items.length ? 'See score' : 'Next'} icon="arrow-forward" onPress={next} />
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  choice: { borderWidth: 1.5, borderRadius: 14, minHeight: 52, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  letter: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  flash: { borderWidth: 1.5, borderRadius: 18, minHeight: 160, padding: 18, gap: 10, justifyContent: 'center' },
  reveal: { borderWidth: 1, borderRadius: 14, padding: 14 },
  help: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  wrong: { borderLeftWidth: 3, paddingLeft: 10, gap: 4 },
});
