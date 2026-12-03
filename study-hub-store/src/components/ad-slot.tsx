import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useStore } from '@/state/store';

// Where the banner ad goes. Build 1 shows a labelled placeholder in dev only.
// Build 2 renders the AdMob banner here (Google test IDs until Sam's AdMob
// account exists). Ads never appear inside a question, only between screens.
export function AdSlot() {
  const { adsRemoved } = useStore();
  const c = useTheme();
  if (adsRemoved || !__DEV__) return null;
  return (
    <View style={[styles.slot, { borderColor: c.border }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <ThemedText type="small" themeColor="textSecondary">Ad space (placeholder)</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { height: 54, borderWidth: 1, borderStyle: 'dashed', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
