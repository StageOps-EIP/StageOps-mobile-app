import * as authApi from '@infra/api/authApi';
import { HttpError, setAuthTokenProvider } from '@infra/api/httpClient';
import { log } from '@infra/logging/log';
import {
  clearStoredSession,
  loadStoredSession,
  saveRefreshToken,
  saveStoredSession,
  type StoredSession,
} from './tokenStore';

const TAG = 'Session';

// The user's session: the access token lives in memory only, the refresh token and the
// email in secure storage (tokenStore). The app stays usable offline while signed in.

export type SessionSnapshot = { status: 'signed-out' } | { status: 'signed-in'; email: string };

const SIGNED_OUT: SessionSnapshot = { status: 'signed-out' };

let _snapshot: SessionSnapshot = SIGNED_OUT;
let _accessToken: string | null = null;
let _renewal: Promise<string | null> | null = null;
/** Bumped on every sign-in and sign-out, so a renewal started before cannot revive an old session. */
let _generation = 0;
const _listeners = new Set<() => void>();

function setSnapshot(next: SessionSnapshot): void {
  _snapshot = next;
  _listeners.forEach(listener => listener());
}

/** Current state. The same object is returned until the state changes. */
export function getSessionSnapshot(): SessionSnapshot {
  return _snapshot;
}

/** Calls `listener` after every change of the session state. Returns the unsubscribe function. */
export function subscribeSession(listener: () => void): () => void {
  _listeners.add(listener);
  return () => {
    _listeners.delete(listener);
  };
}

export function getAccessToken(): string | null {
  return _accessToken;
}

/**
 * Called once at startup. Connects the HTTP client to the session, then reopens the saved
 * session, without waiting for the network: the app must open offline. The server check runs
 * in the background and signs the user out only if the server rejects the session.
 */
export async function restoreSession(): Promise<SessionSnapshot> {
  setAuthTokenProvider({ getAccessToken, refreshAccessToken });

  let stored: StoredSession | null = null;
  try {
    stored = await loadStoredSession();
  } catch (err) {
    // Unreadable secure storage must not block the app: the user just signs in again.
    log.error(TAG, 'Could not read the stored session', err);
  }
  if (!stored) {
    setSnapshot(SIGNED_OUT);
    return _snapshot;
  }

  setSnapshot({ status: 'signed-in', email: stored.email });
  void refreshAccessToken();
  return _snapshot;
}

/** Opens a session with the server. Throws the HTTP error if the server refuses. */
export async function signIn(email: string, password: string): Promise<void> {
  const tokens = await authApi.login(email, password);
  await saveStoredSession({ refreshToken: tokens.refresh_token, email });
  _generation += 1;
  _accessToken = tokens.access_token;
  setSnapshot({ status: 'signed-in', email });
}

/**
 * Gets a new access token with the stored refresh token. Resolves to null when there is no
 * session or the server cannot be reached; signs the user out if the server rejects the session.
 */
export function refreshAccessToken(): Promise<string | null> {
  // One renewal at a time: sending the same refresh token twice would revoke the session.
  if (!_renewal) {
    _renewal = renewTokens().finally(() => {
      _renewal = null;
    });
  }
  return _renewal;
}

async function renewTokens(): Promise<string | null> {
  const generation = _generation;
  try {
    const stored = await loadStoredSession();
    if (!stored) return null;

    const tokens = await authApi.refresh(stored.refreshToken);
    if (generation !== _generation) return null;

    await saveRefreshToken(tokens.refresh_token);
    _accessToken = tokens.access_token;
    return _accessToken;
  } catch (err) {
    if (err instanceof HttpError && err.status === 401 && generation === _generation) {
      log.warn(TAG, 'Session rejected by the server, signing out');
      await endSession();
      return null;
    }
    // Offline, timeout, server error: keep the session, a later call will try again.
    log.warn(TAG, 'Session renewal failed, session kept', err);
    return null;
  }
}

/**
 * Signs the user out on the phone, then on the server if it can be reached. Local data is kept.
 * Never throws: offline, the server session simply expires on its own.
 */
export async function signOut(): Promise<void> {
  let stored: StoredSession | null = null;
  try {
    stored = await loadStoredSession();
  } catch (err) {
    log.warn(TAG, 'Could not read the stored session', err);
  }

  await endSession();
  if (!stored) return;

  try {
    await authApi.logout(stored.refreshToken);
  } catch (err) {
    log.warn(TAG, 'Server logout failed, local session cleared anyway', err);
  }
}

async function endSession(): Promise<void> {
  _generation += 1;
  _accessToken = null;
  try {
    await clearStoredSession();
  } catch (err) {
    log.error(TAG, 'Could not clear the stored session', err);
  }
  setSnapshot(SIGNED_OUT);
}
