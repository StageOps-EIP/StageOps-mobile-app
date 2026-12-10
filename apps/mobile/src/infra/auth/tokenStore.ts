import * as SecureStore from 'expo-secure-store';

import type { OfflineSigningKey } from '@shared/types';

// Secure storage (iOS Keychain / Android Keystore) for what keeps the user signed in.
// Never AsyncStorage or SQLite: the refresh token is a secret.

const REFRESH_TOKEN_KEY = 'auth.refresh_token';
const EMAIL_KEY = 'auth.email';
const OFFLINE_GRANT_KEY = 'auth.offline_grant';

/** Readable only while the phone is unlocked, and never copied to another phone by a backup. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface StoredSession {
  refreshToken: string;
  email: string;
}

/** The offline authorization, with what is needed to check it without network. */
export interface StoredOfflineGrant {
  token: string;
  deviceId: string;
  signingKey: OfflineSigningKey;
}

export async function loadStoredSession(): Promise<StoredSession | null> {
  const [refreshToken, email] = await Promise.all([
    SecureStore.getItemAsync(REFRESH_TOKEN_KEY, OPTIONS),
    SecureStore.getItemAsync(EMAIL_KEY, OPTIONS),
  ]);
  if (!refreshToken || !email) return null;
  return { refreshToken, email };
}

export async function saveStoredSession(session: StoredSession): Promise<void> {
  await SecureStore.setItemAsync(EMAIL_KEY, session.email, OPTIONS);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, session.refreshToken, OPTIONS);
}

/** Replaces the refresh token after a rotation. */
export async function saveRefreshToken(refreshToken: string): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken, OPTIONS);
}

/** Returns null when there is none or when what is stored cannot be read back. */
export async function loadOfflineGrant(): Promise<StoredOfflineGrant | null> {
  const raw = await SecureStore.getItemAsync(OFFLINE_GRANT_KEY, OPTIONS);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredOfflineGrant>;
    const { token, deviceId, signingKey } = value;
    if (typeof token !== 'string' || typeof deviceId !== 'string') return null;
    if (typeof signingKey?.kid !== 'string' || typeof signingKey.x !== 'string') return null;
    return { token, deviceId, signingKey: { kid: signingKey.kid, x: signingKey.x } };
  } catch {
    return null;
  }
}

export async function saveOfflineGrant(grant: StoredOfflineGrant): Promise<void> {
  await SecureStore.setItemAsync(OFFLINE_GRANT_KEY, JSON.stringify(grant), OPTIONS);
}

/** Removes everything: session and offline authorization. */
export async function clearStoredSession(): Promise<void> {
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY, OPTIONS);
  await SecureStore.deleteItemAsync(EMAIL_KEY, OPTIONS);
  await SecureStore.deleteItemAsync(OFFLINE_GRANT_KEY, OPTIONS);
}
