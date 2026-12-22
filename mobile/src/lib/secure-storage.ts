import * as SecureStore from 'expo-secure-store';

/** The JWT lives in the iOS Keychain or the Android Keystore, never in plain storage. */
export const secureStorage = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
