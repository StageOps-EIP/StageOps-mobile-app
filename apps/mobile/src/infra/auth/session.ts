import { Platform } from 'react-native';

import * as authApi from '@infra/api/authApi';
import { HttpError, setAuthTokenProvider } from '@infra/api/httpClient';
import { log } from '@infra/logging/log';
import { OFFLINE_GRANT_RENEW_BEFORE_MS } from '@shared/constants';
import { checkOfflineGrant, readGrantKeyId, type GrantCheck } from './offlineGrant';
import {
  clearStoredSession,
  loadOfflineGrant,
  loadStoredSession,
  saveOfflineGrant,
  saveRefreshToken,
  saveStoredSession,
  type StoredSession,
} from './tokenStore';

const TAG = 'Session';

// The user's session: the access token lives in memory only; the refresh token, the email and
// the offline authorization in secure storage (tokenStore). Without network, the app opens only
// while the offline authorization signed by the server is valid (7 days at most).

/** Why the user was signed out without asking for it; null after a normal sign-out. */
export type SignedOutReason = 'offline-access-expired' | 'session-rejected';

export type SessionSnapshot =
  | { status: 'signed-out'; reason: SignedOutReason | null }
  | { status: 'signed-in'; email: string };

const SIGNED_OUT: SessionSnapshot = { status: 'signed-out', reason: null };

type Renewal =
  | { status: 'renewed'; accessToken: string }
  /** The server refused the session: the user has been signed out. */
  | { status: 'rejected' }
  /** Offline, timeout or server error: the session is kept. */
  | { status: 'unreachable' }
  | { status: 'no-session' };

let _snapshot: SessionSnapshot = SIGNED_OUT;
let _accessToken: string | null = null;
let _renewal: Promise<Renewal> | null = null;
let _grantRequest: Promise<void> | null = null;
/** Bumped on every sign-in and sign-out, so a request started before cannot revive an old session. */
let _generation = 0;
const _listeners = new Set<() => void>();

function setSnapshot(next: SessionSnapshot): void {
  _snapshot = next;
  _listeners.forEach(listener => listener());
}

function setSignedIn(email: string): void {
  if (_snapshot.status === 'signed-in' && _snapshot.email === email) return;
  setSnapshot({ status: 'signed-in', email });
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

function connectHttpClient(): void {
  setAuthTokenProvider({ getAccessToken, refreshAccessToken });
}

// ─────────────────────────────────────────────
// Opening the app
// ─────────────────────────────────────────────

/**
 * Called once at startup: reopens the saved session. With a valid offline authorization the
 * app opens right away and checks the server in the background; without one, it opens only if
 * the server confirms the session now.
 */
export async function restoreSession(): Promise<SessionSnapshot> {
  connectHttpClient();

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
  return openSession(stored.email, true);
}

/**
 * Called when the app comes back to the foreground: signs the user out if the offline
 * authorization expired while the app was in the background and the server cannot confirm
 * the session.
 */
export async function revalidateSession(): Promise<SessionSnapshot> {
  if (_snapshot.status !== 'signed-in') return _snapshot;
  return openSession(_snapshot.email, false);
}

async function openSession(email: string, checkServer: boolean): Promise<SessionSnapshot> {
  const grant = await checkStoredOfflineGrant(email);
  if (grant.valid) {
    setSignedIn(email);
    // Server check in the background; also renews the authorization when it gets old.
    if (checkServer) void refreshAccessToken();
    return _snapshot;
  }

  log.info(TAG, `No valid offline authorization (${grant.reason}), asking the server`);
  const renewal = await renew();
  if (renewal.status === 'renewed') setSignedIn(email);
  else if (renewal.status === 'unreachable') await endSession('offline-access-expired');
  else if (renewal.status === 'no-session') await endSession(null);
  // 'rejected': already signed out by renewTokens.
  return _snapshot;
}

// ─────────────────────────────────────────────
// Sign in / sign out
// ─────────────────────────────────────────────

/**
 * Opens a session with the server and gets an offline authorization. Throws the HTTP error if
 * the server refuses the sign-in; a failed authorization request does not block the sign-in.
 */
export async function signIn(email: string, password: string): Promise<void> {
  connectHttpClient();
  const tokens = await authApi.login(email, password);
  await saveStoredSession({ refreshToken: tokens.refresh_token, email });
  _generation += 1;
  _accessToken = tokens.access_token;
  await fetchAndStoreOfflineGrant(email);
  setSignedIn(email);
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

  await endSession(null);
  if (!stored) return;

  try {
    await authApi.logout(stored.refreshToken);
  } catch (err) {
    log.warn(TAG, 'Server logout failed, local session cleared anyway', err);
  }
}

async function endSession(reason: SignedOutReason | null): Promise<void> {
  _generation += 1;
  _accessToken = null;
  try {
    await clearStoredSession();
  } catch (err) {
    log.error(TAG, 'Could not clear the stored session', err);
  }
  setSnapshot(reason ? { status: 'signed-out', reason } : SIGNED_OUT);
}

// ─────────────────────────────────────────────
// Access token renewal
// ─────────────────────────────────────────────

/**
 * Gets a new access token with the stored refresh token. Resolves to null when there is no
 * session or the server cannot be reached; signs the user out if the server rejects the session.
 */
export async function refreshAccessToken(): Promise<string | null> {
  const renewal = await renew();
  return renewal.status === 'renewed' ? renewal.accessToken : null;
}

function renew(): Promise<Renewal> {
  // One renewal at a time: sending the same refresh token twice would revoke the session.
  if (!_renewal) {
    _renewal = renewTokens().finally(() => {
      _renewal = null;
    });
  }
  return _renewal;
}

async function renewTokens(): Promise<Renewal> {
  const generation = _generation;
  let email: string;
  let accessToken: string;
  try {
    const stored = await loadStoredSession();
    if (!stored) return { status: 'no-session' };
    email = stored.email;

    const tokens = await authApi.refresh(stored.refreshToken);
    if (generation !== _generation) return { status: 'no-session' };

    await saveRefreshToken(tokens.refresh_token);
    accessToken = tokens.access_token;
    _accessToken = accessToken;
  } catch (err) {
    if (err instanceof HttpError && err.status === 401 && generation === _generation) {
      log.warn(TAG, 'Session rejected by the server, signing out');
      await endSession('session-rejected');
      return { status: 'rejected' };
    }
    log.warn(TAG, 'Session renewal failed, session kept', err);
    return { status: 'unreachable' };
  }

  void renewOfflineGrantIfNeeded(email);
  return { status: 'renewed', accessToken };
}

// ─────────────────────────────────────────────
// Offline authorization
// ─────────────────────────────────────────────

/** Checks the stored offline authorization against the signed-in user. Never throws. */
async function checkStoredOfflineGrant(email: string): Promise<GrantCheck> {
  try {
    const grant = await loadOfflineGrant();
    if (!grant) return { valid: false, reason: 'missing' };
    return checkOfflineGrant(grant.token, grant.signingKey, {
      deviceId: grant.deviceId,
      email,
      now: Date.now(),
    });
  } catch (err) {
    log.error(TAG, 'Could not read the offline authorization', err);
    return { valid: false, reason: 'missing' };
  }
}

/** Online only: replaces the authorization when it is missing or has less than 2 days left. */
async function renewOfflineGrantIfNeeded(email: string): Promise<void> {
  const grant = await checkStoredOfflineGrant(email);
  if (grant.valid && grant.expiresAt - Date.now() > OFFLINE_GRANT_RENEW_BEFORE_MS) return;
  if (!_grantRequest) {
    _grantRequest = fetchAndStoreOfflineGrant(email).finally(() => {
      _grantRequest = null;
    });
  }
  await _grantRequest;
}

/** Asks the server for an offline authorization and stores it. Never throws. */
async function fetchAndStoreOfflineGrant(email: string): Promise<void> {
  const generation = _generation;
  try {
    const grant = await authApi.createOfflineGrant(`StageOps mobile (${Platform.OS})`);
    const keys = await authApi.fetchOfflineSigningKeys();
    const signingKey = keys.find(key => key.kid === readGrantKeyId(grant.token));
    if (!signingKey) throw new Error('No public key matches the offline authorization');

    // Checked right away, while online: a wrong phone clock or key shows up here.
    const check = checkOfflineGrant(grant.token, signingKey, {
      deviceId: grant.device_id,
      email,
      now: Date.now(),
    });
    if (!check.valid) throw new Error(`Offline authorization refused: ${check.reason}`);
    if (generation !== _generation) return;

    await saveOfflineGrant({ token: grant.token, deviceId: grant.device_id, signingKey });
    log.info(TAG, 'Offline authorization stored');
  } catch (err) {
    log.warn(TAG, 'Could not get an offline authorization', err);
  }
}
