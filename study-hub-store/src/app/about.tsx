import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, View } from 'react-native';
import { openBrowserAsync } from 'expo-web-browser';

import { ThemedText } from '@/components/themed-text';
import { AppLogo, Card, IconTile, MenuTile, Screen, SectionTitle, TileGrid } from '@/components/ui';
import { router } from 'expo-router';
import { COMPANY, CURRENT, TIP_URL, VERSION_INFO } from '@/lib/about';

// Tips stay web-only: store rules only exempt tax-exempt (charity) donations from in-app billing.
const SHOW_TIP = Platform.OS === 'web';

export default function AboutScreen() {
  const version = Constants.expoConfig?.version ?? '1.0.0';
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 8, marginVertical: 12 }}>
        <AppLogo size={72} />
        <ThemedText type="subtitle">Ace Lab</ThemedText>
        <ThemedText testID="about-version" type="small" themeColor="textSecondary">Version {version} · release {CURRENT}</ThemedText>
      </View>

      <SectionTitle>About {COMPANY.name}</SectionTitle>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <IconTile icon="business" tone="indigo" size={44} />
          <ThemedText type="small" style={{ flex: 1 }}>{COMPANY.name} is an {COMPANY.city}-based software studio. We build Ace Lab so studying feels less like a chore: real practice, your own classes, and your plan in one place.</ThemedText>
        </View>
        <Pressable testID="about-support" onPress={() => router.push('/support')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconTile icon="chatbubbles" tone="teal" size={30} />
          <ThemedText type="small" style={{ flex: 1 }}>Questions, ideas or bugs? Message us in the app</ThemedText>
          <Ionicons name="chevron-forward" size={16} color="#a78bfa" />
        </Pressable>
        {COMPANY.email ? <Pressable onPress={() => openBrowserAsync(`mailto:${COMPANY.email}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><IconTile icon="mail" tone="blue" size={30} /><ThemedText type="small">{COMPANY.email}</ThemedText></Pressable> : null}
        {COMPANY.site ? <Pressable onPress={() => openBrowserAsync(COMPANY.site)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><IconTile icon="globe" tone="purple" size={30} /><ThemedText type="small">{COMPANY.site.replace(/^https?:\/\//, '')}</ThemedText></Pressable> : null}
      </Card>

      <SectionTitle>Version history</SectionTitle>
      {VERSION_INFO.releases.map((r, i) => (
        <Card key={r.id} accent={i === 0}>
          <View testID={`release-${r.id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
            <ThemedText type="smallBold">{r.title}{i === 0 ? ' · new' : ''}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{r.label}</ThemedText>
          </View>
          {r.items.map((it) => (
            <View key={it} style={{ flexDirection: 'row', gap: 8, paddingVertical: 2 }}>
              <ThemedText type="small" themeColor="textSecondary">•</ThemedText>
              <ThemedText type="small" style={{ flex: 1 }}>{it}</ThemedText>
            </View>
          ))}
        </Card>
      ))}

      <SectionTitle>Info</SectionTitle>
      <TileGrid>
        <MenuTile icon="information-circle" tone="slate" label="Credits" sub="Sources & licences" href="/credits" />
        <MenuTile icon="settings" tone="slate" label="Settings" sub="Privacy & options" href="/settings" />
      </TileGrid>

      {SHOW_TIP ? (
        <Pressable testID="about-tip" accessibilityRole="link" accessibilityLabel="Support Ace Lab on Ko-fi" onPress={() => openBrowserAsync(TIP_URL)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'center', marginTop: 18, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#29abe0', opacity: pressed ? 0.8 : 1 })}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="cafe" size={15} color="#ff5e5b" />
          </View>
          <ThemedText type="smallBold" style={{ color: '#fff' }}>Buy us a coffee</ThemedText>
        </Pressable>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center', marginTop: 12 }}>Made in Ottawa by The Ops Desk</ThemedText>
    </Screen>
  );
}
