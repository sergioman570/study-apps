import { useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { ExternalLink } from '@/components/external-link';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, RowLink, Screen, SectionTitle } from '@/components/ui';
import { buyRemoveAds, getRemoveAdsPrice, restorePurchases } from '@/lib/purchases';
import { useStore } from '@/state/store';

// Set by Grizz once the privacy page is live on the Ops Desk site.
const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL ?? '';

export default function SettingsScreen() {
  const { adsRemoved, setAdsRemoved, resetProgress } = useStore();
  const [price, setPrice] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { getRemoveAdsPrice().then(setPrice); }, []);

  const buy = async () => {
    const r = await buyRemoveAds();
    if (r.ok) setAdsRemoved(true);
    else setMsg(r.reason === 'unavailable' ? 'Purchases aren’t available in this version yet.' : 'Purchase didn’t go through.');
  };
  const restore = async () => {
    const ok = await restorePurchases();
    if (ok) setAdsRemoved(true);
    setMsg(ok ? 'Purchase restored.' : 'No purchase found to restore.');
  };
  const reset = () => {
    if (Platform.OS === 'web') { if (globalThis.confirm?.('Reset all progress?')) resetProgress(); return; }
    Alert.alert('Reset all progress?', 'This clears scores and streaks for the account you are using.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: resetProgress },
    ]);
  };

  return (
    <Screen>
      <SectionTitle>Ads</SectionTitle>
      <Card>
        {adsRemoved ? <ThemedText>Ads are removed. Thanks for the support!</ThemedText> : (
          <>
            <ThemedText>Remove ads with a one-time purchase{price ? ` (${price})` : ''}.</ThemedText>
            <Button title="Remove ads" onPress={buy} />
          </>
        )}
        <Button kind="secondary" title="Restore purchase" onPress={restore} />
        {msg ? <ThemedText type="small" themeColor="textSecondary">{msg}</ThemedText> : null}
      </Card>
      <SectionTitle>About</SectionTitle>
      <RowLink href="/credits" icon="document-text" tone="slate" title="Credits and sources" />
      {PRIVACY_URL ? <ExternalLink href={PRIVACY_URL}><ThemedText type="linkPrimary">Privacy policy</ThemedText></ExternalLink> : null}
      <ThemedText type="small" themeColor="textSecondary">Made by The Ops Desk, Ottawa. Your progress is stored on this device, and in your account when you sign in.</ThemedText>
      <SectionTitle>Data</SectionTitle>
      <Button kind="secondary" title="Reset progress" onPress={reset} />
    </Screen>
  );
}
