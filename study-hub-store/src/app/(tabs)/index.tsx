import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppLogo, Button, Card, Hero, IconTile, Loading, MenuTile, RowLink, Screen, SectionTitle, TileGrid } from '@/components/ui';
import { programTags, scoreClass } from '@/content/programs';
import { useTheme } from '@/hooks/use-theme';
import { ACCOUNTS_ENABLED } from '@/lib/api';
import { useAccount } from '@/state/account';
import { pct, toneFor, codeOf, useClasses } from '@/state/classes';
import { countdown, fmtDay, startOfDay, usePlanner } from '@/state/planner';
import { useStore } from '@/state/store';

export default function Home() {
  const c = useTheme();
  const { ready, account, profile } = useAccount();
  const store = useStore();
  const { classes } = useClasses();
  const { items: plan } = usePlanner();
  const [now] = useState(() => Date.now());
  const exams = (plan ?? []).filter((i) => i.kind === 'exam' && i.at >= startOfDay(now)).sort((a, b) => a.at - b.at).slice(0, 3);

  const { mine, recommended } = useMemo(() => {
    const list = classes ?? [];
    const mine = list.filter((x) => x.enrolled).sort((a, b) => Number(b.doneCount > 0 && pct(b) < 1) - Number(a.doneCount > 0 && pct(a) < 1));
    const tags = profile ? programTags(profile.program) : '';
    const recommended = list.filter((x) => !x.enrolled && x.access !== 'draft')
      .map((x) => ({ x, s: scoreClass(x, tags, profile?.level ?? '') })).sort((a, b) => b.s - a.s).slice(0, 4).map((r) => r.x);
    return { mine, recommended };
  }, [classes, profile]);

  if (!ready) return <Screen edges={['top', 'left', 'right']}><Loading /></Screen>;
  if (account && profile === null) return <Redirect href="/onboarding" />;

  if (!account) {
    return (
      <Screen edges={['top', 'left', 'right']}>
        <View style={styles.brand}>
          <AppLogo size={64} />
          <View style={{ flex: 1 }}>
            <ThemedText type="title" style={styles.brandName}>Ace Lab</ThemedText>
            <ThemedText themeColor="textSecondary">Every class. Every quiz. One app.</ThemedText>
          </View>
        </View>
        <Card accent>
          <ThemedText type="subtitle" style={{ fontSize: 22, lineHeight: 28 }}>Study smarter, in short bursts.</ThemedText>
          <ThemedText themeColor="textSecondary">
            Pick your school and program, get classes picked for you, and drill lessons, quizzes and flashcards. Your progress follows you to any device.
          </ThemedText>
          <Button testID="home-signin" icon="sparkles" title="Create free account or sign in" onPress={() => router.push('/account')} disabled={!ACCOUNTS_ENABLED} />
          {!store.onboarded ? <Button kind="ghost" title="Just look around" onPress={store.setOnboarded} /> : null}
        </Card>
        <TileGrid>
          <MenuTile icon="library" tone="indigo" label="Classes" sub="High school to university" onPress={() => router.push('/account')} />
          <MenuTile icon="help-circle" tone="purple" label="Quizzes" sub="Thousands of questions" onPress={() => router.push('/account')} />
          <MenuTile icon="albums" tone="pink" label="Flashcards" sub="Flip, rate, repeat" onPress={() => router.push('/account')} />
          <MenuTile icon="create" tone="teal" label="Your own" sub="Make classes and cards" onPress={() => router.push('/account')} />
          <MenuTile icon="people" tone="blue" label="Join codes" sub="Study with classmates" onPress={() => router.push('/account')} />
          <MenuTile icon="cloud-done" tone="green" label="Never lost" sub="Saved to your account" onPress={() => router.push('/account')} />
        </TileGrid>
      </Screen>
    );
  }

  const name = profile?.displayName || account.email.split('@')[0];
  return (
    <Screen edges={['top', 'left', 'right']}>
      <Hero title={`Hey ${name}`} sub={[profile?.program, profile?.school].filter(Boolean).join(' · ') || 'Ready to study?'} logo />
      <Card accent style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconTile icon="flame" tone="amber" size={48} />
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold" style={{ fontSize: 18 }} testID="streak">{store.streak.days}-day streak</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">Answer one question a day to keep it going.</ThemedText>
        </View>
        {account.role !== 'member' ? <View style={[styles.role, { borderColor: c.accent2 }]}><ThemedText type="smallBold" style={{ color: c.accent2, fontSize: 12 }}>{account.role.toUpperCase()}</ThemedText></View> : null}
      </Card>

      {exams.length ? (
        <>
          <SectionTitle action={<ThemedText type="smallBold" style={{ color: c.accent2 }} onPress={() => router.push('/plan')}>Planner</ThemedText>}>Exam countdown</SectionTitle>
          {exams.map((e) => (
            <RowLink key={e.id} testID={`home-exam-${e.id}`} icon="alarm" tone="rose" kicker={e.course || 'EXAM'} title={e.title} subtitle={fmtDay(e.at)} right={countdown(e.at, now)} href="/plan" />
          ))}
        </>
      ) : null}

      <SectionTitle>Continue</SectionTitle>
      {classes === null ? <Loading /> : mine.length === 0 ? (
        <Card>
          <ThemedText>You haven’t added a class yet.</ThemedText>
          <Button icon="search" title="Browse classes" onPress={() => router.push('/classes/browse')} />
        </Card>
      ) : mine.slice(0, 4).map((x) => (
        <RowLink key={x.id} progress={pct(x)} testID={`home-class-${x.id}`} href={`/classes/${x.id}`} icon={(x.icon || 'book') as never} tone={toneFor(x)} kicker={codeOf(x)} title={x.title}
            subtitle={`${x.doneCount}/${x.lessonCount} lessons${x.itemCount ? ` · ${x.itemCount} items` : ''}`} right={`${Math.round(pct(x) * 100)}%`} />
      ))}

      {recommended.length ? (
        <>
          <SectionTitle>Recommended for you</SectionTitle>
          {recommended.map((x) => (
            <RowLink key={x.id} href={`/classes/${x.id}`} icon={(x.icon || 'book') as never} tone={toneFor(x)} kicker={codeOf(x)} title={x.title} subtitle={x.summary} badge={x.status === 'DRAFT' ? 'DRAFT' : undefined} />
          ))}
        </>
      ) : null}

      <SectionTitle>Quick start</SectionTitle>
      <TileGrid>
        <MenuTile testID="tile-browse" icon="search" tone="indigo" label="Browse" sub="Every subject" href="/classes/browse" />
        <MenuTile testID="tile-join" icon="key" tone="teal" label="Join code" sub="From a classmate" href="/classes/join" />
        <MenuTile testID="tile-new" icon="add-circle" tone="purple" label="New class" sub="Your own cards" href="/classes/new" />
      </TileGrid>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12 },
  brandName: { fontSize: 40, lineHeight: 46, fontWeight: '800' },
  role: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
});
