import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Bar, Card, Hero, IconTile, RowLink, Screen, SectionTitle } from '@/components/ui';
import { PACKS, isQuestion } from '@/content/library';
import { LEVEL_LABEL } from '@/content/types';
import { useAccount } from '@/state/account';
import { pct, toneFor, useClasses } from '@/state/classes';
import { mastery, useStore } from '@/state/store';

function Stat({ icon, tone, value, label }: { icon: never; tone: string; value: string; label: string }) {
  return (
    <Card style={{ flex: 1, alignItems: 'center', minWidth: 96 }}>
      <IconTile icon={icon} tone={tone} size={40} />
      <ThemedText type="smallBold" style={{ fontSize: 22 }}>{value}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
    </Card>
  );
}

export default function ProgressScreen() {
  const { items, streak } = useStore();
  const { account } = useAccount();
  const { classes } = useClasses();
  const stats = Object.values(items);
  const answered = stats.reduce((s, x) => s + x.seen, 0);
  const right = stats.reduce((s, x) => s + x.right, 0);
  const mine = (classes ?? []).filter((c) => c.enrolled);
  const lessonsDone = mine.reduce((s, c) => s + c.doneCount, 0);
  return (
    <Screen edges={['top', 'left', 'right']}>
      <Hero title="Progress" icon="stats-chart" tone="green" />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Stat icon={'flame' as never} tone="amber" value={`${streak.days}`} label="day streak" />
        <Stat icon={'checkmark-done' as never} tone="green" value={`${answered ? Math.round((right / answered) * 100) : 0}%`} label={`of ${answered} right`} />
        <Stat icon={'book' as never} tone="purple" value={`${lessonsDone}`} label="lessons done" />
      </View>
      {account ? (
        <>
          <SectionTitle>Your classes</SectionTitle>
          {mine.length === 0 ? <Card><ThemedText themeColor="textSecondary">Add a class to see progress here.</ThemedText></Card> : mine.map((c) => (
            <View key={c.id} style={{ gap: 6 }}>
              <RowLink href={`/classes/${c.id}`} icon={(c.icon || 'book') as never} tone={toneFor(c)} title={c.title} subtitle={`${c.doneCount}/${c.lessonCount} lessons`} right={`${Math.round(pct(c) * 100)}%`} />
              <Bar value={pct(c)} height={6} />
            </View>
          ))}
        </>
      ) : null}
      {PACKS.length ? <SectionTitle>Offline drills</SectionTitle> : null}
      {PACKS.map((p) => {
        const m = mastery(items, p.topics.flatMap((t) => t.items.filter(isQuestion).map((i) => i.id)));
        return (
          <Card key={p.packId}>
            <ThemedText type="smallBold">{p.subject} · {LEVEL_LABEL[p.level]} — {Math.round(m * 100)}%</ThemedText>
            <Bar value={m} />
          </Card>
        );
      })}
    </Screen>
  );
}
