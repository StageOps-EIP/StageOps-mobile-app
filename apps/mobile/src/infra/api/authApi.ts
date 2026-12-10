import { post } from './httpClient';
import { API_BASE_URL } from '@shared/constants';
import type { TokenPair } from '@shared/types';
import { parseTokenPair } from '@shared/validation';

// The backend rejects unknown body fields: send exactly the documented ones.
// These routes authenticate by their body, never by the Authorization header (`auth: false`).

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
