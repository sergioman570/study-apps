import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Chip, Empty, IconTile, Screen, SectionTitle } from '@/components/ui';
import { api, messageFor, type AccountCard, type Ticket, type TicketStatus } from '@/lib/api';
import { kindOf, STATUS_LABEL, STATUS_TONE } from '@/lib/tickets';
import { ago, initials } from '@/lib/when';
import { useAccount } from '@/state/account';
import { useTheme } from '@/hooks/use-theme';

type AdminTicket = Ticket & { accountId: string; email: string };

// Manager view: contact cards + support tickets. Never anyone's saves, progress, grades or planner.
export default function AdminScreen() {
  const { token, account } = useAccount();
  const c = useTheme();
  const [tab, setTab] = useState<'people' | 'tickets'>('people');
  const [rows, setRows] = useState<AccountCard[] | null>(null);
  const [tickets, setTickets] = useState<AdminTicket[] | null>(null);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [nowAt] = useState(() => Date.now());

  const load = useCallback(() => {
    if (!token) return;
    api.adminAccounts(token).then((r) => setRows(r.accounts)).catch((e) => setMsg(messageFor(e)));
    api.adminTickets(token).then((r) => setTickets(r.tickets)).catch(() => {});
  }, [token]);
  useFocusEffect(load);
  useEffect(() => { const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]); // live-ish: new signups appear

  if (!account || account.role === 'member') return <Screen><ThemedText>Only the owner or an admin can open this.</ThemedText></Screen>;
  const open = tickets?.filter((t) => t.status !== 'done').length ?? 0;
  const ql = q.trim().toLowerCase();
  const people = (rows ?? []).filter((r) => !ql || `${r.name} ${r.email} ${r.school} ${r.program}`.toLowerCase().includes(ql));
  const week = nowAt - 7 * 864e5;

  const setStatus = async (t: AdminTicket, status: TicketStatus) => {
    try { await api.updateTicket(token!, t.id, { status }); load(); } catch (e) { setMsg(messageFor(e)); }
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
        {[['people', 'People', rows?.length ?? 0], ['tickets', 'Tickets', open]].map(([k, label, n]) => (
          <Chip key={k as string} testID={`admin-tab-${k}`} label={`${label} · ${n}`} on={tab === k} onPress={() => setTab(k as never)} />
        ))}
      </View>
      {msg ? <Card><ThemedText>{msg}</ThemedText></Card> : null}

      {tab === 'people' ? (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[['Accounts', rows?.length ?? 0, 'people', 'purple'], ['New this week', rows?.filter((r) => r.createdAt > week).length ?? 0, 'sparkles', 'green'], ['Active this week', rows?.filter((r) => (r.lastSeenAt ?? 0) > week).length ?? 0, 'pulse', 'blue']].map(([l, n, i, t]) => (
              <Card key={l as string} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12 }}>
                <IconTile icon={i as never} tone={t as string} size={30} />
                <ThemedText type="smallBold" style={{ fontSize: 20 }}>{n as number}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11, textAlign: 'center' }}>{l as string}</ThemedText>
              </Card>
            ))}
          </View>
          <TextInput testID="people-search" value={q} onChangeText={setQ} placeholder="Search name, email, school" placeholderTextColor={c.textSecondary}
            style={{ marginTop: 10, borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 12, color: c.text, backgroundColor: c.background }} />
          <SectionTitle>Newest first</SectionTitle>
          {rows && !people.length ? <Empty icon="people" title="No one matches" /> : null}
          {people.map((r) => (
            <Pressable key={r.id} testID={`person-${r.id}`} onPress={() => router.push(`/admin/${r.id}`)}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: r.suspended ? 0.6 : 1 }}>
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#2a2357', borderWidth: 1, borderColor: '#7c3aed', alignItems: 'center', justifyContent: 'center' }}>
                  <ThemedText type="smallBold" style={{ color: '#d8b4fe' }}>{initials(r.name, r.email)}</ThemedText>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText type="smallBold">{r.name || 'No name yet'}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{r.email}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12 }}>Joined {ago(r.createdAt)} · active {ago(r.lastSeenAt)} · {r.classCount} classes</ThemedText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Badge tone={r.role === 'member' ? 'success' : 'accent'} text={r.suspended ? 'PAUSED' : r.role.toUpperCase()} />
                  {r.openTickets ? <Badge tone="warn" text={`${r.openTickets} TICKET${r.openTickets > 1 ? 'S' : ''}`} /> : null}
                </View>
              </Card>
            </Pressable>
          ))}
        </>
      ) : (
        <>
          {tickets && !tickets.length ? <Empty icon="chatbubbles" title="No tickets yet" sub="Ideas, bugs and questions from users land here." /> : null}
          {tickets?.map((t) => {
            const k = kindOf(t.kind);
            return (
              <Card key={t.id}>
                <View testID={`ticket-${t.id}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <IconTile icon={k.icon as never} tone={k.tone} size={34} />
                  <View style={{ flex: 1 }}>
                    <ThemedText type="smallBold">{t.title}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{k.label} · {t.email} · {ago(t.createdAt)}</ThemedText>
                  </View>
                  <Badge tone={STATUS_TONE[t.status]} text={STATUS_LABEL[t.status].toUpperCase()} />
                </View>
                <ThemedText type="small" style={{ marginTop: 8 }}>{t.details}</ThemedText>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  {(['open', 'in_progress', 'done'] as TicketStatus[]).map((s) => <Chip key={s} label={STATUS_LABEL[s]} on={t.status === s} onPress={() => setStatus(t, s)} />)}
                  <Chip label="Open person" onPress={() => router.push(`/admin/${t.accountId}`)} />
                </View>
              </Card>
            );
          })}
        </>
      )}
      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center', marginTop: 10 }}>Study work, grades and saves stay private to each person.</ThemedText>
      {tab === 'tickets' && tickets?.length ? <Button kind="ghost" title="Copy tickets as JSON" icon="copy" onPress={() => { if (typeof navigator !== 'undefined' && navigator.clipboard) navigator.clipboard.writeText(JSON.stringify(tickets, null, 2)).then(() => setMsg('Copied all tickets as JSON.')); }} /> : null}
    </Screen>
  );
}
