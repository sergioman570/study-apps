import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Button, Empty, Hero, Loading, MenuTile, RowLink, Screen, SectionTitle, TileGrid } from '@/components/ui';
import { messageFor } from '@/lib/api';
import { useAccount } from '@/state/account';
import { pct, toneFor, codeOf, useClasses } from '@/state/classes';

export default function MyClasses() {
  const { account } = useAccount();
  const { classes, error, refresh } = useClasses();

  if (!account) {
    return (
      <Screen edges={['top', 'left', 'right']}>
        <Hero title="Classes" icon="library" tone="indigo" />
        <Empty icon="lock-closed" title="Sign in to add classes" sub="Your classes, progress and saves stay with your account.">
          <Button testID="classes-signin" title="Sign in" onPress={() => router.push('/account')} />
        </Empty>
      </Screen>
    );
  }
  const mine = (classes ?? []).filter((c) => c.enrolled);
  const courses = mine.filter((c) => codeOf(c)).sort((a, b) => (a.subject + a.title).localeCompare(b.subject + b.title));
  const own = mine.filter((c) => !codeOf(c) && c.access === 'personal');
  const joined = mine.filter((c) => !codeOf(c) && c.access !== 'personal');
  return (
    <Screen edges={['top', 'left', 'right']}>
      <Hero title="My classes" sub={classes ? `${mine.length} added` : undefined} icon="library" tone="indigo" />
      <TileGrid>
        <MenuTile testID="classes-browse" icon="search" tone="indigo" label="Browse" sub="Every subject" href="/classes/browse" />
        <MenuTile testID="classes-join" icon="key" tone="teal" label="Join code" sub="Classmate’s class" href="/classes/join" />
        <MenuTile testID="classes-new" icon="add-circle" tone="purple" label="New class" sub="Make your own" href="/classes/new" />
      </TileGrid>
      {error && !classes ? (
        <Empty icon="cloud-offline" title="Couldn’t load your classes" sub={messageFor(error)}><Button title="Try again" onPress={refresh} /></Empty>
      ) : classes === null ? <Loading /> : mine.length === 0 ? (
        <Empty icon="sparkles" title="No classes yet" sub="Browse the catalog or make your own class for anything you’re taking." />
      ) : (
        <>
          {courses.length ? <SectionTitle>Your courses</SectionTitle> : null}
          {courses.map((c) => (
            <RowLink key={c.id} progress={pct(c)} testID={`class-${c.id}`} href={`/classes/${c.id}`} icon={(c.icon || 'book') as never} tone={toneFor(c)} kicker={codeOf(c)} title={c.title}
              subtitle={`${c.lessonCount} lessons · ${c.itemCount} items${c.visibility === 'private' ? ' · only you' : c.access === 'code' ? ' · join-code class' : ''}`} right={`${Math.round(pct(c) * 100)}%`}
              badge={c.status === 'DRAFT' ? 'DRAFT · NOT QA-CLEARED' : undefined} />
          ))}
          {joined.length ? <SectionTitle>Added</SectionTitle> : null}
          {joined.map((c) => (
            <RowLink key={c.id} progress={pct(c)} testID={`class-${c.id}`} href={`/classes/${c.id}`} icon={(c.icon || 'book') as never} tone={toneFor(c)} kicker={codeOf(c)} title={c.title}
                subtitle={`${c.doneCount}/${c.lessonCount} lessons${c.visibility === 'private' ? ' · private' : ''}`} right={`${Math.round(pct(c) * 100)}%`}
                badge={c.status === 'DRAFT' ? 'DRAFT · NOT QA-CLEARED' : undefined} />
          ))}
          {own.length ? <SectionTitle>Made by you</SectionTitle> : null}
          {own.map((c) => (
            <RowLink key={c.id} testID={`class-${c.id}`} href={`/classes/${c.id}`} icon={(c.icon || 'create') as never} tone="purple" title={c.title}
              subtitle={`${c.lessonCount} lessons · ${c.itemCount} cards & questions`} />
          ))}
        </>
      )}
      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center', marginTop: 8 }}>Leaving a class keeps your progress. Add it back any time.</ThemedText>
    </Screen>
  );
}
