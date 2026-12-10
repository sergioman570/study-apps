import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Hero, Screen } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api, messageFor } from '@/lib/api';
import { useAccount } from '@/state/account';
import { refreshClasses } from '@/state/classes';

export default function Join() {
  const c = useTheme();
  const { token } = useAccount();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    if (!token) return router.push('/account');
    setBusy(true); setMsg('');
    try {
      const r = await api.join(token, code);
      await refreshClasses();
      router.replace(`/classes/${r.classId}`);
    } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };
  return (
    <Screen>
      <Hero title="Join a class" sub="Got a code from a classmate or teacher? Enter it here." icon="key" tone="teal" />
      <Card>
        <Field testID="join-code" label="Class code" value={code} onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
          placeholder="e.g. K7Q2MX" autoCapitalize="characters" style={{ fontSize: 24, letterSpacing: 6, textAlign: 'center' }} onSubmitEditing={go} />
        <Button testID="join-go" title="Join class" icon="enter" onPress={go} busy={busy} disabled={code.length < 4} />
        {msg ? <ThemedText type="small" style={{ color: c.danger }}>{msg}</ThemedText> : null}
      </Card>
    </Screen>
  );
}
