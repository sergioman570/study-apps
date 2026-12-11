import { router } from 'expo-router';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Hero, IconTile, MenuTile, Screen, SectionTitle, TileGrid } from '@/components/ui';
import { PACKS } from '@/content/library';
import { useAccount } from '@/state/account';
import { useStore } from '@/state/store';

export default function More() {
  const { account, profile } = useAccount();
  const { syncStatus } = useStore();
  const staff = account?.role === 'owner' || account?.role === 'admin';
  return (
    <Screen edges={['top', 'left', 'right']}>
      <Hero title="More" icon="grid" />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconTile icon={account ? 'person' : 'person-outline'} tone={account ? 'purple' : 'slate'} size={48} />
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold" style={{ fontSize: 17 }}>{account ? profile?.displayName || account.email : 'Not signed in'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {account ? (syncStatus === 'saved' ? 'Progress saved to your account' : syncStatus === 'saving' ? 'Saving…' : syncStatus === 'offline' ? 'Offline: will save when back online' : 'Signed in') : 'Sign in to save progress everywhere'}
          </ThemedText>
        </View>
      </Card>

      <SectionTitle>You</SectionTitle>
      <TileGrid>
        <MenuTile testID="more-account" icon="person-circle" tone="purple" label="Account" sub={account ? 'Sign out, switch' : 'Sign in'} href="/account" />
        <MenuTile testID="more-profile" icon="school" tone="indigo" label="School" sub={profile?.school || 'Set your school'} onPress={() => router.push(account ? '/profile' : '/account')} />
        <MenuTile icon="stats-chart" tone="green" label="Progress" sub="Streak & scores" href="/progress" />
        <MenuTile icon="settings" tone="slate" label="Settings" sub="App options" href="/settings" />
      </TileGrid>

      <SectionTitle>Study</SectionTitle>
      <TileGrid>
        <MenuTile icon="search" tone="blue" label="Browse" sub="All classes" href="/classes/browse" />
        <MenuTile icon="key" tone="teal" label="Join code" sub="Classmate’s class" href="/classes/join" />
        <MenuTile icon="add-circle" tone="pink" label="New class" sub="Your own cards" href="/classes/new" />
        {PACKS.slice(0, 3).map((p) => <MenuTile key={p.packId} icon="flash" tone="amber" label={p.subject} sub="Offline drills" href={`/pack/${p.packId}`} />)}
      </TileGrid>

      {staff ? (
        <>
          <SectionTitle>{account?.role === 'owner' ? 'Owner' : 'Admin'}</SectionTitle>
          <TileGrid>
            <MenuTile testID="more-admin" icon="people" tone="rose" label="People" sub="Accounts & tickets" href="/admin" />
            {account?.role === 'owner' ? <MenuTile testID="more-archive" icon="archive" tone="amber" label="Study Hub" sub="Your old data" href="/archive" /> : null}
          </TileGrid>
        </>
      ) : null}

      <SectionTitle>Help & about</SectionTitle>
      <TileGrid>
        <MenuTile testID="more-support" icon="chatbubbles" tone="teal" label="Support" sub="Ideas, bugs, help" href="/support" />
        <MenuTile testID="more-about" icon="information-circle" tone="slate" label="About" sub="Version & what’s new" href="/about" />
        <MenuTile icon="document-text" tone="slate" label="Credits" sub="Sources & licences" href="/credits" />
      </TileGrid>
      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center', marginTop: 12 }}>Ace Lab · The Ops Desk</ThemedText>
    </Screen>
  );
}
