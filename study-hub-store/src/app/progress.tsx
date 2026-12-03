import { ThemedText } from '@/components/themed-text';
import { Bar, Card, Screen, SectionTitle } from '@/components/ui';
import { PACKS, isQuestion } from '@/content/library';
import { LEVEL_LABEL } from '@/content/types';
import { mastery, useStore } from '@/state/store';

export default function ProgressScreen() {
  const { items, streak } = useStore();
  const answered = Object.values(items).reduce((s, x) => s + x.seen, 0);
  const right = Object.values(items).reduce((s, x) => s + x.right, 0);
  return (
    <Screen>
      <Card>
        <ThemedText type="smallBold">🔥 {streak.days}-day streak</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{answered} answers · {answered ? Math.round((right / answered) * 100) : 0}% right</ThemedText>
      </Card>
      <SectionTitle>By subject</SectionTitle>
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
