import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { Platform } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

const icon = (on: keyof typeof Ionicons.glyphMap, off: keyof typeof Ionicons.glyphMap) =>
  function TabIcon({ focused, color }: { focused: boolean; color: import("react-native").ColorValue }) {
    return <Ionicons name={focused ? on : off} size={24} color={color as string} />;
  };

// Home sits in the middle of the bar but is still where the app opens.
export const unstable_settings = { initialRouteName: 'index' };

export default function TabsLayout() {
  const c = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent2,
        tabBarInactiveTintColor: c.textSecondary,
        tabBarStyle: {
          backgroundColor: 'rgba(12,10,30,0.96)', borderTopColor: c.border, height: Platform.OS === 'web' ? 64 : undefined, paddingTop: 6,
          ...(Platform.OS === 'web' ? { boxShadow: '0 -8px 30px rgba(124,58,237,0.18)' } : {}),
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        sceneStyle: { backgroundColor: c.background },
      }}>
      <Tabs.Screen name="classes" options={{ title: 'Classes', tabBarIcon: icon('library', 'library-outline'), tabBarButtonTestID: 'tab-classes' }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('calendar', 'calendar-outline'), tabBarButtonTestID: 'tab-plan' }} />
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home', 'home-outline'), tabBarButtonTestID: 'tab-home' }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress', tabBarIcon: icon('stats-chart', 'stats-chart-outline'), tabBarButtonTestID: 'tab-progress' }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('grid', 'grid-outline'), tabBarButtonTestID: 'tab-more' }} />
    </Tabs>
  );
}
