import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Hero, IconTile, RowLink, Screen, SectionTitle } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { ACCOUNTS_ENABLED, messageFor } from '@/lib/api';
import { useAccount } from '@/state/account';
import { useStore } from '@/state/store';

export default function AccountScreen() {
  const c = useTheme();
  const { account, requestCode, verifyCode, signOut } = useAccount();
  const { syncStatus } = useStore();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [wait, setWait] = useState(0);
  const [mins, setMins] = useState(10);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const input = [styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.background }];

  const send = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await requestCode(email);
      setStep('code'); setCode(''); setWait(r.resendAfterSeconds); setMins(r.expiresMinutes);
    } catch (e) {
      const s = (e as { body?: { resendAfterSeconds?: number }; code?: string });
      if (s?.code === 'resend-too-soon') {
        // A code is already on its way: go straight to entering it.
        setStep('code'); setWait(s.body?.resendAfterSeconds ?? 60);
        setMsg(`A code was just sent. Enter it below, or ask for a new one in ${s.body?.resendAfterSeconds ?? 60}s.`);
      } else setMsg(messageFor(e));
    }
    setBusy(false);
  };
  const verify = async () => {
    setBusy(true); setMsg('');
    try {
      await verifyCode(email, code);
      setStep('email'); setCode('');
      router.replace('/');
    } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };

  if (account) {
    return (
      <Screen>
        <Hero title="Account" icon="person-circle" />
        <Card accent>
          <ThemedText type="smallBold">Signed in</ThemedText>
          <ThemedText testID="signed-in-email">{account.email}</ThemedText>
          {account.role !== 'member' ? <ThemedText type="small" themeColor="textSecondary">Role: {account.role}</ThemedText> : null}
          <ThemedText type="small" themeColor="textSecondary">
            {syncStatus === 'saved' ? 'Your progress is saved to your account.' : syncStatus === 'saving' ? 'Saving…' : syncStatus === 'offline' ? 'Offline. Progress will save when you reconnect.' : ''}
          </ThemedText>
        </Card>
        <RowLink href="/classes" icon="library" tone="indigo" title="My classes" />
        <RowLink href="/profile" icon="school" tone="teal" title="School & program" subtitle="Change what we recommend" />
        {account.role === 'owner' || account.role === 'admin' ? <RowLink href="/admin" icon="people" tone="rose" title="Accounts" subtitle="Manage who has admin" /> : null}
        <SectionTitle>Switch account</SectionTitle>
        <ThemedText type="small" themeColor="textSecondary">Signing out keeps this account’s work saved. The next person signs in with their own email and sees only their own work.</ThemedText>
        <Button kind="secondary" title="Sign out" onPress={() => { signOut(); setEmail(''); setStep('email'); }} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
        <IconTile icon="flash" size={72} />
        <ThemedText type="title" style={{ fontSize: 34, lineHeight: 40, fontWeight: '800' }}>Ace Lab</ThemedText>
      </View>
      <Card accent>
        <ThemedText type="subtitle">Sign in or create your free account</ThemedText>
        <ThemedText themeColor="textSecondary">New here? The same steps create your free account. We email you a 6-digit code. No password.</ThemedText>
        {!ACCOUNTS_ENABLED ? <ThemedText type="small" themeColor="textSecondary">Accounts aren’t available in this build. Everything still works on this device.</ThemedText> : null}
        {step === 'email' ? (
          <>
            <TextInput
              testID="email-input" accessibilityLabel="Email" style={input} value={email} onChangeText={setEmail}
              placeholder="you@example.com" placeholderTextColor={c.textSecondary}
              autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={send}
            />
            <Button title={busy ? 'Sending…' : 'Email me a code'} onPress={send} disabled={busy || !email.includes('@') || !ACCOUNTS_ENABLED} />
            <Button testID="have-code" kind="ghost" title="I already have a code" onPress={() => { setStep('code'); setMsg(''); }} disabled={!email.includes('@')} />
          </>
        ) : (
          <>
            <ThemedText type="small">Enter the 6-digit code we emailed to {email}. Codes work for {mins} minutes.</ThemedText>
            <TextInput
              testID="code-input" accessibilityLabel="6-digit code" style={[input, styles.code]} value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000" placeholderTextColor={c.textSecondary}
              keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} onSubmitEditing={verify}
            />
            <Button title={busy ? 'Checking…' : 'Sign in'} onPress={verify} disabled={busy || code.length !== 6} />
            <Button kind="secondary" title={wait > 0 ? `Send a new code (${wait}s)` : 'Send a new code'} onPress={send} disabled={busy || wait > 0} />
            <Button kind="secondary" title="Use a different email" onPress={() => { setStep('email'); setMsg(''); }} />
          </>
        )}
        {msg ? <ThemedText type="small" style={{ color: c.danger }} accessibilityLiveRegion="polite">{msg}</ThemedText> : null}
      </Card>
      <ThemedText type="small" themeColor="textSecondary">You can keep studying without an account. Signing in saves your progress so it comes back on any phone.</ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 14, minHeight: 50, paddingHorizontal: 14, fontSize: 16 },
  code: { fontSize: 24, letterSpacing: 8, textAlign: 'center' },
});
