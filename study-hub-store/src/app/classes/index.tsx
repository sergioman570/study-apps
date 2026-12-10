import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, RowLink, Screen } from '@/components/ui';
import { api, messageFor, type ClassRow } from '@/lib/api';
import { useAccount } from '@/state/account';

export default function ClassesScreen() {
  const { token, account } = useAccount();
  const [rows, setRows] = useState<ClassRow[] | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    setMsg('');
    api.classes(token).then((r) => setRows(r.classes)).catch((e) => setMsg(messageFor(e)));
  }, [token]);
  useFocusEffect(load);

  if (!account) {
    return (
      <Screen>
        <Card>
          <ThemedText>Sign in to add classes. Lessons open after you add a class.</ThemedText>
          <Button title="Sign in or create account" onPress={() => router.push('/account')} />
        </Card>
      </Screen>
    );
  }

  const enroll = async (id: string) => {
    setBusy(id);
    try { await api.enroll(token!, id); load(); } catch (e) { setMsg(messageFor(e)); }
    setBusy(null);
  };

  return (
    <Screen>
      <ThemedText type="small" themeColor="textSecondary">Add any shared class. Lessons open after you add it.</ThemedText>
      {msg ? <Card><ThemedText>{msg}</ThemedText><Button kind="secondary" title="Try again" onPress={load} /></Card> : null}
      {rows === null && !msg ? <ThemedText themeColor="textSecondary">Loading…</ThemedText> : null}
      {rows?.length === 0 ? <Card><ThemedText>No classes yet.</ThemedText></Card> : null}
      {rows?.map((c) => (
        <View key={c.id} style={{ gap: 6 }}>
          {c.enrolled ? (
            <RowLink href={`/classes/${c.id}`} title={c.title} subtitle={`${c.lessonCount} lessons`} />
          ) : (
            <Card>
              <ThemedText type="smallBold" style={{ fontSize: 16 }}>{c.title}</ThemedText>
              {c.summary ? <ThemedText type="small" themeColor="textSecondary">{c.summary}</ThemedText> : null}
              <ThemedText type="small" themeColor="textSecondary">{c.lessonCount} lessons</ThemedText>
              <Button testID={`enroll-${c.id}`} title={busy === c.id ? 'Adding…' : 'Add class'} onPress={() => enroll(c.id)} disabled={busy !== null} />
            </Card>
          )}
          {c.visibility === 'private' ? <Badge text="PRIVATE · ONLY YOU" /> : null}
        </View>
      ))}
    </Screen>
  );
}
