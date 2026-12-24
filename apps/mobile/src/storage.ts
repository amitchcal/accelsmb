import * as SecureStore from "expo-secure-store";
/** The phone's own encrypted storage (Keychain on iPhone, Keystore on Android). */
export const read = (key: string) => SecureStore.getItemAsync(key);
export const write = (key: string, value: string) => SecureStore.setItemAsync(key, value);
export const remove = (key: string) => SecureStore.deleteItemAsync(key);
