import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { api, messageFor, type Role } from '@/lib/api';
import { useAccount } from '@/state/account';

type Row = { id: string; email: string; role: Role; createdAt: number };

// Admins and the owner see masked emails and roles only. No one's saves,
// progress, classes or private lessons are ever shown here.
export default function AdminScreen() {
  const { token, account } = useAccount();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    if (!token) return;
    api.adminAccounts(token).then((r) => setRows(r.accounts)).catch((e) => setMsg(messageFor(e)));
  }, [token]);
  useFocusEffect(load);

  if (!account || account.role === 'member') return <Screen><ThemedText>Only the owner or an admin can open this.</ThemedText></Screen>;
  const isOwner = account.role === 'owner';
  const set = async (id: string, role: 'admin' | 'member') => {
    try { await api.grant(token!, id, role); load(); } catch (e) { setMsg(messageFor(e)); }
  };

  return (
    <Screen>
      <ThemedText type="small" themeColor="textSecondary">
        {isOwner ? 'Granting admin lets someone manage accounts. It never shows them anyone’s saves, progress or private lessons.' : 'Only the owner can grant or remove admin.'}
      </ThemedText>
      {msg ? <Card><ThemedText>{msg}</ThemedText></Card> : null}
      {rows?.map((r) => (
        <Card key={r.id}>
          <ThemedText type="smallBold">{r.email}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{r.role}</ThemedText>
          {isOwner && r.role !== 'owner' ? (
            r.role === 'admin'
              ? <Button kind="secondary" title="Remove admin" onPress={() => set(r.id, 'member')} />
              : <Button kind="secondary" title="Make admin" onPress={() => set(r.id, 'admin')} />
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}
