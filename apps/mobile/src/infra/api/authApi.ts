import { get, post } from './httpClient';
import { API_BASE_URL } from '@shared/constants';
import type { OfflineGrantResponse, OfflineSigningKey, TokenPair } from '@shared/types';
import {
  parseOfflineGrantResponse,
  parseOfflineSigningKeys,
  parseTokenPair,
} from '@shared/validation';

// The backend rejects unknown body fields: send exactly the documented ones.
// Login, refresh and logout authenticate by their body, never by the Authorization header
// (`auth: false`).

/** POST /api/auth/login — opens a session. */
export async function login(email: string, password: string): Promise<TokenPair> {
  const raw = await post<unknown>(
    `${API_BASE_URL}/api/auth/login`,
    { email, password },
    { auth: false },
  );
  return parseTokenPair(raw);
}

/**
 * POST /api/auth/refresh — exchanges the refresh token for a new pair.
 * The old refresh token becomes invalid; reusing it revokes the whole session.
 */
export async function refresh(refreshToken: string): Promise<TokenPair> {
  const raw = await post<unknown>(
    `${API_BASE_URL}/api/auth/refresh`,
    { refresh_token: refreshToken },
    { auth: false },
  );
  return parseTokenPair(raw);
}

/** POST /api/auth/logout — revokes the session on the server. */
export async function logout(refreshToken: string): Promise<void> {
  await post<unknown>(
    `${API_BASE_URL}/api/auth/logout`,
    { refresh_token: refreshToken },
    { auth: false },
  );
}

/**
 * POST /api/auth/offline-grants — registers this phone as a device (2 to 100 characters)
 * and returns an offline authorization for it. Needs an access token.
 */
export async function createOfflineGrant(deviceName: string): Promise<OfflineGrantResponse> {
  const raw = await post<unknown>(`${API_BASE_URL}/api/auth/offline-grants`, {
    name: deviceName,
  });
  return parseOfflineGrantResponse(raw);
}

/** GET /.well-known/jwks.json — public keys that verify offline authorizations. */
export async function fetchOfflineSigningKeys(): Promise<OfflineSigningKey[]> {
  const raw = await get<unknown>(`${API_BASE_URL}/.well-known/jwks.json`, { auth: false });
  return parseOfflineSigningKeys(raw);
}
