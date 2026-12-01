import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';

import { MockExam } from '@/components/mock-exam';
import { Markdown } from '@/components/markdown';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { PACKS, TOOL_LABEL, getPack, toolsFor, type Tool } from '@/content/library';
import { useTheme } from '@/hooks/use-theme';

export default function ToolScreen() {
  const { packId, tool } = useLocalSearchParams<{ packId: string; tool: Tool }>();
  const pack = getPack(packId);
  if (!pack || !toolsFor(pack).includes(tool)) return <Screen><ThemedText>Not available.</ThemedText></Screen>;
  const e = pack.extras ?? {};
  const title = `${pack.subject}: ${TOOL_LABEL[tool]}`;
  return (
    <>
      <Stack.Screen options={{ title: TOOL_LABEL[tool] }} />
      {tool === 'exam' && e.exam ? <MockExam exam={e.exam} title={title} /> : (
        <Screen>
          {tool === 'glossary' ? <Glossary terms={e.glossary ?? []} /> : null}
          {tool === 'cheatsheet' ? <Markdown text={e.cheatSheet_md ?? ''} /> : null}
          {tool === 'guide' ? <Markdown text={e.studyGuide_md ?? ''} /> : null}
          {tool === 'examples' ? (e.workedExamples ?? []).map((x) => (
            <Card key={x.id}>
              <ThemedText type="smallBold">{x.n}. {x.title}{x.topic ? ` · Topic ${x.topic}` : ''}</ThemedText>
              <Markdown text={x.body_md} small />
            </Card>
          )) : null}
          {tool === 'activities' ? (pack.activities ?? []).map((a) => (
            <Reveal key={a.id} title={`${a.n}. ${a.title}${a.topic ? ` · Topic ${a.topic}` : ''}`} body={a.body_md} answer={a.marking_md} answerLabel="Show marking guide" />
          )) : null}
          {tool === 'games' ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">Play solo or with friends. Answers are hidden until you tap.</ThemedText>
              {(pack.games ?? []).map((g) => <Reveal key={g.id} title={`${g.n}. ${g.title}`} body={g.body_md} answer={g.answers_md} answerLabel="Show answers" />)}
            </>
          ) : null}
        </Screen>
      )}
    </>
  );
}

function Reveal({ title, body, answer, answerLabel }: { title: string; body: string; answer: string; answerLabel: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <ThemedText type="smallBold">{title}</ThemedText>
      <Markdown text={body} small />
      {answer ? (open ? <><ThemedText type="smallBold">Answers</ThemedText><Markdown text={answer} small /></> : <Button kind="secondary" title={answerLabel} onPress={() => setOpen(true)} />) : null}
    </Card>
  );
}

function Glossary({ terms }: { terms: { term: string; def: string; example?: string }[] }) {
  const c = useTheme();
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? terms.filter((t) => t.term.toLowerCase().includes(s) || t.def.toLowerCase().includes(s)) : terms;
  }, [q, terms]);
  return (
    <View style={{ gap: 8 }}>
      <TextInput value={q} onChangeText={setQ} placeholder={`Search ${terms.length} terms`} placeholderTextColor={c.textSecondary} accessibilityLabel="Search glossary"
        style={{ borderWidth: 1, borderColor: c.border, backgroundColor: c.backgroundElement, color: c.text, borderRadius: 12, padding: 12, fontSize: 16 }} />
      {shown.map((t) => (
        <Card key={t.term}>
          <ThemedText type="smallBold">{t.term}</ThemedText>
          <ThemedText type="small">{t.def}</ThemedText>
          {t.example ? <ThemedText type="small" themeColor="textSecondary" style={{ fontStyle: 'italic' }}>{t.example}</ThemedText> : null}
        </Card>
      ))}
      {!shown.length ? <ThemedText themeColor="textSecondary">No matches.</ThemedText> : null}
    </View>
  );
}

export function generateStaticParams() {
  return PACKS.flatMap((p) => toolsFor(p).map((tool) => ({ packId: p.packId, tool })));
}
