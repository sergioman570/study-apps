import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AccountProvider } from '@/state/account';
import { StoreProvider, useStore } from '@/state/store';

SplashScreen.preventAutoHideAsync();

function Nav() {
  const { ready } = useStore();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const c = Colors[scheme];
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.background, card: c.background, text: c.text, primary: c.accent, border: c.border } }}>
      <Stack screenOptions={{ headerShadowVisible: false, headerBackTitle: 'Back' }}>
        <Stack.Screen name="index" options={{ title: 'Ace Lab' }} />
        <Stack.Screen name="pack/[packId]/index" options={{ title: '' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/index" options={{ title: '' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/drill" options={{ title: 'Drill' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/cards" options={{ title: 'Flashcards' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/learn" options={{ title: 'Learn' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/practice" options={{ title: 'Practice' }} />
        <Stack.Screen name="pack/[packId]/tools/[tool]" options={{ title: '' }} />
        <Stack.Screen name="progress" options={{ title: 'Progress' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="credits" options={{ title: 'Credits' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="classes/index" options={{ title: 'My classes' }} />
        <Stack.Screen name="classes/[classId]" options={{ title: '' }} />
        <Stack.Screen name="lesson/[lessonId]" options={{ title: '' }} />
        <Stack.Screen name="admin" options={{ title: 'Accounts' }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AccountProvider>
        <StoreProvider>
          <Nav />
        </StoreProvider>
      </AccountProvider>
    </SafeAreaProvider>
  );
}
