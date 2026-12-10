import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Session token: Keychain/Keystore on phones; web falls back to local storage.
const web = Platform.OS === 'web';
export const secure = {
  get: (k: string) => (web ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (web ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (web ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};
