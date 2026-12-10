import * as SecureStore from 'expo-secure-store';

// Secure storage (iOS Keychain / Android Keystore) for what keeps the user signed in.
// Never AsyncStorage or SQLite: the refresh token is a secret.

const REFRESH_TOKEN_KEY = 'auth.refresh_token';
const EMAIL_KEY = 'auth.email';

/** Readable only while the phone is unlocked, and never copied to another phone by a backup. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface StoredSession {
  refreshToken: string;
  email: string;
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

export async function clearStoredSession(): Promise<void> {
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY, OPTIONS);
  await SecureStore.deleteItemAsync(EMAIL_KEY, OPTIONS);
}
