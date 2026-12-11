import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { UpdateBanner } from '@/components/update-banner';
import { Colors } from '@/constants/theme';
import { AccountProvider } from '@/state/account';
import { StoreProvider, useStore } from '@/state/store';

SplashScreen.preventAutoHideAsync();

function Nav() {
  const { ready } = useStore();
  const c = Colors.dark;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  return (
    <ThemeProvider value={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: c.background, card: '#0d0b22', text: c.text, primary: c.accent2, border: c.border } }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShadowVisible: false, headerBackTitle: 'Back', headerTintColor: c.accent2, headerTitleStyle: { color: c.text, fontWeight: '700' }, contentStyle: { backgroundColor: c.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Ace Lab' }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, title: 'Welcome' }} />
        <Stack.Screen name="pack/[packId]/index" options={{ title: '' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/index" options={{ title: '' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/drill" options={{ title: 'Drill' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/cards" options={{ title: 'Flashcards' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/learn" options={{ title: 'Learn' }} />
        <Stack.Screen name="pack/[packId]/[topicId]/practice" options={{ title: 'Practice' }} />
        <Stack.Screen name="pack/[packId]/tools/[tool]" options={{ title: '' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="about" options={{ title: 'About' }} />
        <Stack.Screen name="credits" options={{ title: 'Credits' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="profile" options={{ title: 'School & program' }} />
        <Stack.Screen name="classes/[classId]/index" options={{ title: '' }} />
        <Stack.Screen name="classes/new" options={{ title: 'New class' }} />
        <Stack.Screen name="classes/join" options={{ title: 'Join a class' }} />
        <Stack.Screen name="classes/browse" options={{ title: 'Browse classes' }} />
        <Stack.Screen name="classes/[classId]/add" options={{ title: 'Add a lesson' }} />
        <Stack.Screen name="lesson/[lessonId]" options={{ title: '' }} />
        <Stack.Screen name="admin/index" options={{ title: 'People & tickets' }} />
        <Stack.Screen name="admin/[accountId]" options={{ title: '' }} />
        <Stack.Screen name="support" options={{ title: 'Support' }} />
        <Stack.Screen name="planner/edit" options={{ title: "" }} />
        <Stack.Screen name="archive" options={{ title: 'Study Hub archive' }} />
      </Stack>
      <UpdateBanner />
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
