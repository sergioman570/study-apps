import { Stack, useLocalSearchParams } from 'expo-router';
import { Fragment } from 'react';

import { AdSlot } from '@/components/ad-slot';
import { ThemedText } from '@/components/themed-text';
import { Badge, RowLink, Screen, SectionTitle } from '@/components/ui';
import { PACKS, TOOL_LABEL, getPack, questionIds, toolsFor, topicsByLevel } from '@/content/library';
import { LEVEL_LABEL } from '@/content/types';
import { mastery, useStore } from '@/state/store';

export default function PackScreen() {
  const { packId } = useLocalSearchParams<{ packId: string }>();
  const pack = getPack(packId);
  const { items } = useStore();
  if (!pack) return <Screen><ThemedText>That subject isn’t available.</ThemedText></Screen>;
  const tools = toolsFor(pack);
  return (
    <Screen>
      <Stack.Screen options={{ title: pack.level === 'all' ? pack.subject : `${pack.subject} · ${LEVEL_LABEL[pack.level]}` }} />
      {pack.qa.status !== 'CLEARED' ? <Badge text="SAMPLE · NOT FOR RELEASE" /> : null}
      {topicsByLevel(pack).map((g) => (
        <Fragment key={`g-${g.level}`}>
          <SectionTitle>{g.level ? LEVEL_LABEL[g.level] : 'Topics'}</SectionTitle>
          {g.topics.map((t) => (
            <RowLink key={t.id} icon="layers" tone="indigo" href={`/pack/${pack.packId}/${t.id}`} title={`${t.n ?? ''}${t.n ? '. ' : ''}${t.title}`}
              subtitle={[t.lecture ? 'Lesson' : null, `${t.items.length} drills`, t.assignment?.length ? `${t.assignment.length} practice` : null].filter(Boolean).join(' · ')}
              right={`${Math.round(mastery(items, questionIds([t])) * 100)}%`} />
          ))}
        </Fragment>
      ))}
      {tools.length ? <SectionTitle>Study tools</SectionTitle> : null}
      {tools.map((tool) => <RowLink key={tool} href={`/pack/${pack.packId}/tools/${tool}`} title={TOOL_LABEL[tool]} icon="construct" tone="teal" />)}
      <AdSlot />
    </Screen>
  );
}

export function generateStaticParams() {
  return PACKS.map((p) => ({ packId: p.packId }));
}
