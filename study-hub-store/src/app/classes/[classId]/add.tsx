import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Hero, Screen } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api, messageFor, type LessonItem } from '@/lib/api';
import { useAccount } from '@/state/account';
import { refreshClasses } from '@/state/classes';

type NewItem = Omit<LessonItem, 'id'>;

/** "front | back" per line -> flashcards. */
export function parseCards(text: string): NewItem[] {
  return text.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p.length >= 2 && p[0] && p[1])
    .map(([front, ...rest]) => ({ type: 'card', front, back: rest.join(' | ') }) as NewItem);
}

/** "question | right answer | wrong | wrong" per line -> multiple choice (answers shuffled). "question | true" -> true/false. */
export function parseQuestions(text: string): NewItem[] {
  return text.split('\n').map((l) => l.split('|').map((x) => x.trim()).filter(Boolean)).filter((p) => p.length >= 2).map((p) => {
    const [q, right, ...wrong] = p;
    if (!wrong.length && /^(true|false)$/i.test(right)) return { type: 'tf', q, answer: /^true$/i.test(right) } as NewItem;
    const options = [right, ...wrong];
    const order = options.map((o, i) => ({ o, k: (o.length * 31 + i * 17 + q.length) % 7 })).sort((a, b) => a.k - b.k).map((x) => x.o);
    return { type: 'mc', q, options: order, answer: order.indexOf(right) } as NewItem;
  }).filter((x) => x.type !== 'mc' || (x as unknown as { options: string[] }).options.length >= 2);
}

export default function AddLesson() {
  const c = useTheme();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { token } = useAccount();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [cards, setCards] = useState('');
  const [qs, setQs] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const items = useMemo(() => [...parseCards(cards), ...parseQuestions(qs)], [cards, qs]);

  const save = async () => {
    if (!token || !classId) return;
    setBusy(true); setMsg('');
    try {
      await api.addLesson(token, classId, { title, bodyMd: notes, items });
      await refreshClasses();
      router.back();
    } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };
  const area = { minHeight: 120, textAlignVertical: 'top' as const, paddingVertical: 12 };
  return (
    <Screen>
      <Hero title="Add a lesson" sub="Notes, flashcards and quiz questions. Fill in any or all." icon="create" />
      <Card>
        <Field testID="lesson-title-input" label="Lesson title" value={title} onChangeText={setTitle} placeholder="e.g. Week 3: Thesis statements" maxLength={120} />
        <Field testID="lesson-notes" label="Notes" value={notes} onChangeText={setNotes} placeholder={'Write or paste your notes.\n- Bullets work\n**Bold** works'} multiline style={area} />
      </Card>
      <Card>
        <Field testID="lesson-cards" label="Flashcards: one per line, front | back" value={cards} onChangeText={setCards} placeholder={'Thesis | The one-sentence main claim of an essay\nTopic sentence | First sentence of a paragraph'} multiline style={area} autoCapitalize="none" />
        <Field testID="lesson-questions" label="Questions: question | right answer | wrong | wrong (or question | true)" value={qs} onChangeText={setQs} placeholder={'Where does a thesis usually go? | End of the intro | In the conclusion | In the title\nA thesis can be a question. | false'} multiline style={area} autoCapitalize="none" />
        <ThemedText type="small" themeColor="textSecondary" testID="item-count">{items.length} cards and questions ready</ThemedText>
      </Card>
      <Button testID="save-lesson" icon="save" title="Save lesson" onPress={save} busy={busy} disabled={!title.trim()} />
      {msg ? <ThemedText type="small" style={{ color: c.danger }}>{msg}</ThemedText> : null}
    </Screen>
  );
}
