import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Chip, Empty, Field, IconTile, Screen, SectionTitle } from '@/components/ui';
import { CURRENT } from '@/lib/about';
import { api, messageFor, type Ticket, type TicketKind } from '@/lib/api';
import { kindOf, STATUS_LABEL, STATUS_TONE, TICKET_KINDS } from '@/lib/tickets';
import { ago } from '@/lib/when';
import { useAccount } from '@/state/account';

export default function SupportScreen() {
  const { token, account } = useAccount();
  const [kind, setKind] = useState<TicketKind>('idea');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [replyOk, setReplyOk] = useState(true);
  const [trap, setTrap] = useState(''); // hidden honeypot: real people never fill it
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [mine, setMine] = useState<Ticket[] | null>(null);

  const load = useCallback(() => { if (token) api.myTickets(token).then((r) => setMine(r.tickets)).catch(() => {}); }, [token]);
  useFocusEffect(load);

  if (!account || !token) return <Screen><Empty icon="chatbubbles" title="Sign in to contact us" sub="So we can reply to you in the app." /></Screen>;
  const send = async () => {
    setBusy(true); setMsg('');
    try {
      await api.sendTicket(token, { kind, title: title.trim(), details: details.trim(), replyOk, appVersion: CURRENT, platform: Platform.OS, website: trap || undefined });
      setTitle(''); setDetails(''); setMsg('Sent! Thanks, we read every one.'); load();
    } catch (e) { setMsg(messageFor(e)); } finally { setBusy(false); }
  };

  return (
    <Screen>
      <Card accent>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <IconTile icon="chatbubbles" tone="teal" size={44} />
          <ThemedText type="small" style={{ flex: 1 }}>Got an idea, found a bug, or something bugging you? Tell us here. We reply right in the app.</ThemedText>
        </View>
      </Card>
      <SectionTitle>What is it?</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TICKET_KINDS.map((k) => <Chip key={k.key} testID={`kind-${k.key}`} label={k.label} on={kind === k.key} onPress={() => setKind(k.key)} />)}
      </View>
      <Field testID="ticket-title" label="Short title" value={title} onChangeText={setTitle} maxLength={120} placeholder={kind === 'bug' ? 'e.g. Timer freezes on mock 2' : 'e.g. Add a dark/light switch'} />
      <Field testID="ticket-details" label="Details" value={details} onChangeText={setDetails} maxLength={4000} multiline style={{ minHeight: 110, textAlignVertical: 'top' }} placeholder={kind === 'bug' ? 'What did you do, what happened, what did you expect?' : 'Tell us more'} />
      {Platform.OS === 'web' ? <View style={{ position: 'absolute', left: -9999, width: 1, height: 1, overflow: 'hidden' }} aria-hidden><Field value={trap} onChangeText={setTrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" tabIndex={-1} /></View> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 6 }}>
        <ThemedText type="small">Okay to reply to me in the app</ThemedText>
        <Switch value={replyOk} onValueChange={setReplyOk} />
      </View>
      <Button testID="ticket-send" title="Send" icon="paper-plane" busy={busy} disabled={title.trim().length < 3 || !details.trim()} onPress={send} />
      {msg ? <ThemedText testID="ticket-msg" type="small" themeColor="textSecondary" style={{ textAlign: 'center', marginTop: 6 }}>{msg}</ThemedText> : null}

      {mine?.length ? <SectionTitle>Your messages</SectionTitle> : null}
      {mine?.map((t) => {
        const k = kindOf(t.kind);
        return (
          <Card key={t.id}>
            <View testID={`my-ticket-${t.id}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <IconTile icon={k.icon as never} tone={k.tone} size={34} />
              <View style={{ flex: 1 }}>
                <ThemedText type="smallBold">{t.title}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{k.label} · {ago(t.createdAt)}</ThemedText>
              </View>
              <Badge tone={STATUS_TONE[t.status]} text={STATUS_LABEL[t.status].toUpperCase()} />
            </View>
            {t.reply ? <ThemedText type="small" style={{ marginTop: 8 }}>💬 {t.reply}</ThemedText> : null}
          </Card>
        );
      })}
    </Screen>
  );
}
