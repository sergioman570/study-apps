import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Hero, Loading, RowLink, Screen } from '@/components/ui';
import { router } from 'expo-router';
import { api, messageFor, type VaultEntry } from '@/lib/api';
import { useAccount } from '@/state/account';

// Owner only: what came over from Study Hub (cloud backup and private files).
export default function Archive() {
  const { token, account } = useAccount();
  const [list, setList] = useState<VaultEntry[] | null>(null);
  const [open, setOpen] = useState<VaultEntry | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!token || account?.role !== 'owner') return;
    api.vault(token).then((r) => setList(r.entries)).catch((e) => setMsg(messageFor(e)));
  }, [token, account]);

  if (account?.role !== 'owner') return <Screen><Empty icon="lock-closed" title="Owner only"><Button title="Go home" icon="home" onPress={() => router.replace('/')} /></Empty></Screen>;
  const pretty = (d?: string) => { try { return JSON.stringify(JSON.parse(d ?? ''), null, 2).slice(0, 60000); } catch { return (d ?? '').slice(0, 60000); } };
  return (
    <Screen>
      <Hero title="Study Hub archive" sub="Everything carried over from your Study Hub account. Only you can see this." icon="archive" tone="amber" />
      {msg ? <Card><ThemedText>{msg}</ThemedText></Card> : null}
      {open ? (
        <>
          <RowLink icon="arrow-back" tone="slate" title="Back to the list" onPress={() => setOpen(null)} />
          <Card><ThemedText type="smallBold">{open.key}</ThemedText><Text selectable style={{ color: '#e9e7ff', fontFamily: 'monospace', fontSize: 12 }}>{pretty(open.data)}</Text></Card>
        </>
      ) : list === null && !msg ? <Loading /> : list?.length === 0 ? (
        <Empty icon="time" title="Nothing imported yet" sub="Your Study Hub data shows up here after the import runs." />
      ) : list?.map((e) => (
        <RowLink key={e.key} icon="document" tone="amber" title={e.key} subtitle={`${e.source ?? ''} · ${Math.round((e.size ?? 0) / 1024)} KB`}
          onPress={() => token && api.vaultEntry(token, e.key).then((r) => setOpen(r.entry)).catch((x) => setMsg(messageFor(x)))} />
      ))}
    </Screen>
  );
}
