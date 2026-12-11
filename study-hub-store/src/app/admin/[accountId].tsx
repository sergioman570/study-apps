import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Chip, Empty, Field, IconTile, Loading, Screen, SectionTitle } from '@/components/ui';
import { api, messageFor, type AccountCard, type Ticket, type TicketStatus } from '@/lib/api';
import { kindOf, STATUS_LABEL, STATUS_TONE } from '@/lib/tickets';
import { ago, initials } from '@/lib/when';
import { useAccount } from '@/state/account';

type Detail = { account: AccountCard & { devices: number; note?: string }; classes: { id: string; title: string; code: string; personal: boolean }[]; tickets: Ticket[] };

// One person's contact card. Shows who they are, their class names and their tickets.
// Never their saves, progress, grades or planner.
export default function PersonScreen() {
  const { accountId } = useLocalSearchParams<{ accountId: string }>();
  const { token, account: me } = useAccount();
  const [d, setD] = useState<Detail | null>(null);
  const [note, setNote] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [replies, setReplies] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    if (!token || !accountId) return;
    api.adminAccount(token, accountId).then((r) => { setD(r); setNote(r.account.note ?? ''); }).catch((e) => setMsg(messageFor(e)));
  }, [token, accountId]);
  useFocusEffect(load);

  if (!me || me.role === 'member') return <Screen><Empty icon="lock-closed" title="Owner and admins only"><Button title="Go home" icon="home" onPress={() => router.replace('/')} /></Empty></Screen>;
  if (!d) return <Screen>{msg ? <Empty icon="alert-circle" title={msg} /> : <Loading />}</Screen>;
  const a = d.account; const owner = me.role === 'owner'; const isOwnerCard = a.role === 'owner';
  const run = async (f: () => Promise<unknown>, done: string) => { setMsg(''); try { await f(); setMsg(done); load(); } catch (e) { setMsg(messageFor(e)); } };
  const ticket = (t: Ticket, x: { status?: TicketStatus; reply?: string }) => run(() => api.updateTicket(token!, t.id, x), 'Ticket updated.');

  return (
    <Screen>
      <Stack.Screen options={{ title: a.name || 'Account' }} />
      <Card accent style={{ alignItems: 'center', gap: 6, paddingVertical: 18 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: '#2a2357', borderWidth: 2, borderColor: '#a855f7', alignItems: 'center', justifyContent: 'center' }}>
          <ThemedText type="subtitle" style={{ color: '#e9d5ff' }}>{initials(a.name, a.email)}</ThemedText>
        </View>
        <ThemedText testID="person-name" type="subtitle" style={{ fontSize: 22 }}>{a.name || 'No name yet'}</ThemedText>
        <ThemedText testID="person-email" type="small" themeColor="textSecondary">{a.email}</ThemedText>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Badge tone="accent" text={a.role.toUpperCase()} />
          {a.suspended ? <Badge text="PAUSED" /> : <Badge tone="success" text="ACTIVE" />}
        </View>
        {a.school || a.program ? <ThemedText type="small" themeColor="textSecondary">{[a.school, a.program].filter(Boolean).join(' · ')}</ThemedText> : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[['Joined', ago(a.createdAt), 'calendar', 'purple'], ['Last active', ago(a.lastSeenAt), 'pulse', 'blue'], ['Devices', String(a.devices), 'phone-portrait', 'teal']].map(([l, v, i, t]) => (
          <Card key={l} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12 }}>
            <IconTile icon={i as never} tone={t} size={28} />
            <ThemedText type="smallBold" style={{ fontSize: 13, textAlign: 'center' }}>{v}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>{l}</ThemedText>
          </Card>
        ))}
      </View>

      <SectionTitle>Permissions</SectionTitle>
      <Card style={{ gap: 8 }}>
        {isOwnerCard ? <ThemedText type="small" themeColor="textSecondary">The owner account can’t be changed.</ThemedText> : owner ? (
          <>
            {a.role === 'admin'
              ? <Button testID="perm-member" kind="secondary" icon="remove-circle" title="Remove admin" onPress={() => run(() => api.grant(token!, a.id, 'member'), 'Now a member.')} />
              : <Button testID="perm-admin" kind="secondary" icon="shield-checkmark" title="Make admin" onPress={() => run(() => api.grant(token!, a.id, 'admin'), 'Now an admin.')} />}
            {a.suspended
              ? <Button testID="perm-restore" kind="secondary" icon="play-circle" title="Restore account" onPress={() => run(() => api.adminAction(token!, a.id, 'restore'), 'Account restored.')} />
              : <Button testID="perm-suspend" kind="ghost" icon="pause-circle" title="Pause account (signs them out)" onPress={() => run(() => api.adminAction(token!, a.id, 'suspend'), 'Account paused.')} />}
          </>
        ) : <ThemedText type="small" themeColor="textSecondary">Only the owner can change roles or pause accounts.</ThemedText>}
        {!isOwnerCard ? <Button testID="perm-signout" kind="ghost" icon="log-out" title="Sign out all devices" onPress={() => run(() => api.adminAction(token!, a.id, 'signout'), 'Signed out everywhere. They sign back in with a fresh email code.')} /> : null}
        {owner && !isOwnerCard ? (
          <>
            <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: 6 }}>Lost access to their email? Move the account to a new sign-in email (no passwords in Ace Lab; they get a code there).</ThemedText>
            <Field testID="perm-email" value={newEmail} onChangeText={setNewEmail} placeholder="new email" autoCapitalize="none" keyboardType="email-address" />
            <Button testID="perm-email-save" kind="secondary" icon="mail" title="Change sign-in email" disabled={!newEmail.includes('@')} onPress={() => run(() => api.adminAction(token!, a.id, 'email', undefined, newEmail.trim()), 'Sign-in email changed. They were signed out.')} />
          </>
        ) : null}
        <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12 }}>Admins can manage accounts and tickets. Nobody can see anyone’s saves, progress, grades or planner.</ThemedText>
      </Card>
      {msg ? <ThemedText testID="person-msg" type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>{msg}</ThemedText> : null}

      <SectionTitle>Classes · {d.classes.length}</SectionTitle>
      <Card style={{ gap: 6 }}>
        {d.classes.length ? d.classes.map((cl) => (
          <View key={cl.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <ThemedText type="small" style={{ flex: 1 }}>{cl.code ? `${cl.code} · ` : ''}{cl.title}</ThemedText>
            {cl.personal ? <Badge tone="accent" text="OWN" /> : null}
          </View>
        )) : <ThemedText type="small" themeColor="textSecondary">No classes yet.</ThemedText>}
      </Card>

      <SectionTitle>Tickets · {d.tickets.length}</SectionTitle>
      {d.tickets.length ? d.tickets.map((t) => {
        const k = kindOf(t.kind);
        return (
          <Card key={t.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <IconTile icon={k.icon as never} tone={k.tone} size={32} />
              <View style={{ flex: 1 }}>
                <ThemedText type="smallBold">{t.title}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{k.label} · {ago(t.createdAt)}{t.appVersion ? ` · ${t.appVersion}` : ''}{t.platform ? ` · ${t.platform}` : ''}</ThemedText>
              </View>
              <Badge tone={STATUS_TONE[t.status]} text={STATUS_LABEL[t.status].toUpperCase()} />
            </View>
            <ThemedText type="small">{t.details}</ThemedText>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {(['open', 'in_progress', 'done'] as TicketStatus[]).map((s) => <Chip key={s} label={STATUS_LABEL[s]} on={t.status === s} onPress={() => ticket(t, { status: s })} />)}
            </View>
            {t.replyOk ? (
              <>
                <Field placeholder={t.reply || 'Reply (shows in their Support screen)'} value={replies[t.id] ?? ''} onChangeText={(v) => setReplies((r) => ({ ...r, [t.id]: v }))} maxLength={2000} />
                <Button kind="secondary" icon="send" title="Send reply" disabled={!(replies[t.id] ?? '').trim()} onPress={() => { ticket(t, { reply: replies[t.id]!.trim() }); setReplies((r) => ({ ...r, [t.id]: '' })); }} />
              </>
            ) : <ThemedText type="small" themeColor="textSecondary">They asked not to get a reply.</ThemedText>}
          </Card>
        );
      }) : <Empty icon="chatbubbles" title="No tickets from this person" />}

      {owner && !isOwnerCard ? (
        <>
          <SectionTitle>Staff note (only you see this)</SectionTitle>
          <Field testID="person-note" value={note} onChangeText={setNote} maxLength={2000} multiline placeholder="e.g. Grizz’s test account" style={{ minHeight: 70, textAlignVertical: 'top' }} />
          <Button kind="secondary" icon="save" title="Save note" onPress={() => run(() => api.adminAction(token!, a.id, 'note', note), 'Note saved.')} />
        </>
      ) : null}
      <Button kind="ghost" title="Back to people" onPress={() => router.back()} />
    </Screen>
  );
}
