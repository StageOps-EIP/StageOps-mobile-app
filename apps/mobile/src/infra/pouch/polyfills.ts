import { getRandomValues } from 'expo-crypto';

// PouchDB generates revision ids with `uuid`, whose React Native build relies on
// crypto.getRandomValues — not provided by Hermes in Expo Go. expo-crypto ships in Expo Go.
const globalWithCrypto = globalThis as { crypto?: { getRandomValues?: unknown } };

if (typeof globalWithCrypto.crypto?.getRandomValues !== 'function') {
  globalWithCrypto.crypto = { ...globalWithCrypto.crypto, getRandomValues };
}
