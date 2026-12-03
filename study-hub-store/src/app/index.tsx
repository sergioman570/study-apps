import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AdSlot } from '@/components/ad-slot';
import { ThemedText } from '@/components/themed-text';
import { Badge, Bar, Button, Card, RowLink, Screen, SectionTitle } from '@/components/ui';
import { PACKS, isQuestion, subjects } from '@/content/library';
import { LEVEL_LABEL } from '@/content/types';
import { mastery, useStore } from '@/state/store';

export default function Home() {
  const store = useStore();
  const list = subjects();

  if (!store.onboarded) {
    return (
      <Screen>
        <Card>
          <ThemedText type="subtitle">Study smarter, in short bursts.</ThemedText>
          <ThemedText themeColor="textSecondary">
            Pick a subject and level, then drill questions, flip flashcards and track what you know. Everything works offline and your progress stays on your phone.
          </ThemedText>
          <Button title="Get started" onPress={store.setOnboarded} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.top}>
        <Card style={{ flex: 1 }}>
          <ThemedText type="smallBold">🔥 {store.streak.days}-day streak</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">Answer one question a day to keep it going.</ThemedText>
        </Card>
      </View>
      <View style={styles.links}>
        <Link href="/progress" asChild><Pressable accessibilityRole="link"><ThemedText type="linkPrimary">Progress</ThemedText></Pressable></Link>
        <Link href="/settings" asChild><Pressable accessibilityRole="link"><ThemedText type="linkPrimary">Settings</ThemedText></Pressable></Link>
      </View>

      {PACKS.length === 0 ? (
        <Card><ThemedText>New subjects are on the way. Check back soon.</ThemedText></Card>
      ) : null}

      {list.map((s, n) => {
        const header = n === 0 || list[n - 1].family !== s.family ? s.family : null;
        return (
          <View key={s.subject} style={{ gap: 8 }}>
            {header ? <SectionTitle>{header}</SectionTitle> : null}
            {s.packs.map((p) => {
              const ids = p.topics.flatMap((t) => t.items.filter(isQuestion).map((i) => i.id));
              return (
                <View key={p.packId} style={{ gap: 6 }}>
                  <RowLink href={`/pack/${p.packId}`} title={`${s.subject} · ${LEVEL_LABEL[p.level]}`} subtitle={`${p.topics.length} topics · ${ids.length} questions`} right={`${Math.round(mastery(store.items, ids) * 100)}%`} />
                  {p.qa.status !== 'CLEARED' ? <Badge text="SAMPLE · NOT FOR RELEASE" /> : null}
                  <Bar value={mastery(store.items, ids)} />
                </View>
              );
            })}
          </View>
        );
      })}
      <AdSlot />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: 8 },
  links: { flexDirection: 'row', gap: 20, justifyContent: 'flex-end' },
});
