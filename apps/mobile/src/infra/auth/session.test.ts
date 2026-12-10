import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import * as authApi from '@infra/api/authApi';
import { HttpError, HttpNetworkError } from '@infra/api/httpClient';
import type { TokenPair } from '@shared/types';
import {
  DAY_SECONDS,
  makeTestGrant,
  nowSeconds,
  TEST_DEVICE_ID,
  TEST_EMAIL,
  testSigningKey,
} from './offlineGrant.testUtils';
import {
  getAccessToken,
  getSessionSnapshot,
  refreshAccessToken,
  restoreSession,
  revalidateSession,
  signIn,
  signOut,
  subscribeSession,
} from './session';

// In-memory stand-in for the phone's secure storage.
const mockSecureStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: async (key: string) => mockSecureStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockSecureStore.delete(key);
  },
}));

jest.mock('@infra/api/authApi', () => ({
  login: jest.fn(),
  refresh: jest.fn(),
  logout: jest.fn(),
  createOfflineGrant: jest.fn(),
  fetchOfflineSigningKeys: jest.fn(),
}));

jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const login = jest.mocked(authApi.login);
const refresh = jest.mocked(authApi.refresh);
const logout = jest.mocked(authApi.logout);
const createOfflineGrant = jest.mocked(authApi.createOfflineGrant);
const fetchOfflineSigningKeys = jest.mocked(authApi.fetchOfflineSigningKeys);

const GRANT_KEY = 'auth.offline_grant';
const SIGNED_OUT = { status: 'signed-out', reason: null };
const SIGNED_IN = { status: 'signed-in', email: TEST_EMAIL };

function tokens(n: number): TokenPair {
  return { access_token: `access-${n}`, refresh_token: `refresh-${n}` };
}

function offline() {
  return new HttpNetworkError('url', new Error('offline'));
}

function storedRefreshToken(): string | undefined {
  return mockSecureStore.get('auth.refresh_token');
}

/** Replaces the stored offline authorization with one ending at `exp` (seconds). */
function storeGrantEndingAt(exp: number): void {
  const grant = {
    token: makeTestGrant({ exp }),
    deviceId: TEST_DEVICE_ID,
    signingKey: testSigningKey(),
  };
  mockSecureStore.set(GRANT_KEY, JSON.stringify(grant));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Lets background work (server check, authorization renewal) finish. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0));
}

async function signInAsRegie(): Promise<void> {
  login.mockResolvedValueOnce(tokens(1));
  await signIn(TEST_EMAIL, 'Mot-de-passe-42!');
}

beforeEach(async () => {
  logout.mockResolvedValue(undefined);
  await signOut(); // back to a signed-out session between tests
  await settle();
  mockSecureStore.clear();
  jest.clearAllMocks();
  logout.mockResolvedValue(undefined);
  createOfflineGrant.mockImplementation(async () => ({
    token: makeTestGrant(),
    device_id: TEST_DEVICE_ID,
  }));
  fetchOfflineSigningKeys.mockResolvedValue([testSigningKey()]);
});

describe('signIn', () => {
  it('keeps the refresh token in secure storage and the access token in memory', async () => {
    await signInAsRegie();

    expect(getSessionSnapshot()).toEqual(SIGNED_IN);
    expect(storedRefreshToken()).toBe('refresh-1');
    expect(getAccessToken()).toBe('access-1');
    expect([...mockSecureStore.values()]).not.toContain('access-1');
  });

  it('stores an offline authorization for this phone', async () => {
    await signInAsRegie();

    expect(createOfflineGrant).toHaveBeenCalledWith(expect.stringContaining('StageOps mobile'));
    expect(mockSecureStore.has(GRANT_KEY)).toBe(true);
  });

  it('still signs in when the authorization cannot be obtained', async () => {
    createOfflineGrant.mockRejectedValueOnce(new HttpError(500, '', 'url'));

    await signInAsRegie();

    expect(getSessionSnapshot()).toEqual(SIGNED_IN);
    expect(mockSecureStore.has(GRANT_KEY)).toBe(false);
  });

  it('does not store an authorization that does not check out', async () => {
    createOfflineGrant.mockResolvedValueOnce({
      token: makeTestGrant({ email: 'autre@theatre.fr' }),
      device_id: TEST_DEVICE_ID,
    });

    await signInAsRegie();

    expect(mockSecureStore.has(GRANT_KEY)).toBe(false);
  });

  it('stays signed out and stores nothing when the server refuses', async () => {
    login.mockRejectedValueOnce(new HttpError(401, '', 'url'));

    await expect(signIn(TEST_EMAIL, 'faux')).rejects.toBeInstanceOf(HttpError);
    expect(getSessionSnapshot()).toEqual(SIGNED_OUT);
    expect(mockSecureStore.size).toBe(0);
  });
});

describe('restoreSession', () => {
  it('opens on the login screen when nothing is stored', async () => {
    await expect(restoreSession()).resolves.toEqual(SIGNED_OUT);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('opens right away with a valid authorization, without waiting for the network', async () => {
    await signInAsRegie();
    const server = deferred<TokenPair>();
    refresh.mockReturnValueOnce(server.promise);

    // The server has not answered yet, the user is already in.
    await expect(restoreSession()).resolves.toEqual(SIGNED_IN);

    server.resolve(tokens(2));
    await refreshAccessToken(); // joins the background check started by restoreSession
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(storedRefreshToken()).toBe('refresh-2');
  });

  it('opens offline while the authorization is valid', async () => {
    await signInAsRegie();
    storeGrantEndingAt(nowSeconds() + 3600); // one hour left
    refresh.mockRejectedValue(offline());

    await expect(restoreSession()).resolves.toEqual(SIGNED_IN);
    await settle();
    expect(getSessionSnapshot()).toEqual(SIGNED_IN);
  });

  it('asks to sign in again when offline and the authorization has expired', async () => {
    await signInAsRegie();
    storeGrantEndingAt(nowSeconds() - 60);
    refresh.mockRejectedValueOnce(offline());

    await expect(restoreSession()).resolves.toEqual({
      status: 'signed-out',
      reason: 'offline-access-expired',
    });
    expect(storedRefreshToken()).toBeUndefined();
  });

  it('opens when online even if the authorization expired, and gets a new one', async () => {
    await signInAsRegie();
    storeGrantEndingAt(nowSeconds() - 60);
    createOfflineGrant.mockClear();
    refresh.mockResolvedValueOnce(tokens(2));

    await expect(restoreSession()).resolves.toEqual(SIGNED_IN);
    await settle();

    expect(createOfflineGrant).toHaveBeenCalledTimes(1);
    // The new authorization is valid: back in the foreground, no server needed.
    await expect(revalidateSession()).resolves.toEqual(SIGNED_IN);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('signs out with an explanation when the server closed the session', async () => {
    await signInAsRegie();
    storeGrantEndingAt(nowSeconds() - 60);
    refresh.mockRejectedValueOnce(new HttpError(401, '', 'url'));

    await expect(restoreSession()).resolves.toEqual({
      status: 'signed-out',
      reason: 'session-rejected',
    });
  });
});

describe('revalidateSession (app back to the foreground)', () => {
  beforeEach(signInAsRegie);

  it('keeps the user in while the authorization is valid, without calling the server', async () => {
    await expect(revalidateSession()).resolves.toEqual(SIGNED_IN);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('signs out when the authorization expired in the background and the server is unreachable', async () => {
    storeGrantEndingAt(nowSeconds() - 60);
    refresh.mockRejectedValueOnce(offline());

    await expect(revalidateSession()).resolves.toEqual({
      status: 'signed-out',
      reason: 'offline-access-expired',
    });
  });
});

describe('refreshAccessToken', () => {
  beforeEach(async () => {
    await signInAsRegie();
    createOfflineGrant.mockClear();
  });

  it('sends the refresh token only once when several requests need a new token', async () => {
    const server = deferred<TokenPair>();
    refresh.mockReturnValueOnce(server.promise);

    const first = refreshAccessToken();
    const second = refreshAccessToken();
    server.resolve(tokens(2));

    await expect(Promise.all([first, second])).resolves.toEqual(['access-2', 'access-2']);
    // A second call with refresh-1 would make the server revoke the whole session.
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(storedRefreshToken()).toBe('refresh-2');
  });

  it('renews the authorization when it has less than 2 days left', async () => {
    storeGrantEndingAt(nowSeconds() + DAY_SECONDS);
    refresh.mockResolvedValueOnce(tokens(2));

    await refreshAccessToken();
    await settle();

    expect(createOfflineGrant).toHaveBeenCalledTimes(1);
  });

  it('keeps the authorization when it has more than 2 days left', async () => {
    refresh.mockResolvedValueOnce(tokens(2));

    await refreshAccessToken();
    await settle();

    expect(createOfflineGrant).not.toHaveBeenCalled();
  });

  it('signs out when the server rejects the session', async () => {
    refresh.mockRejectedValueOnce(new HttpError(401, '', 'url'));
    const listener = jest.fn();
    const unsubscribe = subscribeSession(listener);

    await expect(refreshAccessToken()).resolves.toBeNull();

    expect(getSessionSnapshot()).toEqual({ status: 'signed-out', reason: 'session-rejected' });
    expect(mockSecureStore.size).toBe(0);
    expect(listener).toHaveBeenCalled();
    unsubscribe();
  });

  it('keeps the session when offline', async () => {
    refresh.mockRejectedValueOnce(offline());

    await expect(refreshAccessToken()).resolves.toBeNull();

    expect(getSessionSnapshot()).toEqual(SIGNED_IN);
    expect(storedRefreshToken()).toBe('refresh-1');
  });

  it('does not bring the session back if the user signed out during the renewal', async () => {
    const server = deferred<TokenPair>();
    refresh.mockReturnValueOnce(server.promise);

    const renewal = refreshAccessToken();
    await signOut();
    server.resolve(tokens(2));

    await expect(renewal).resolves.toBeNull();
    expect(getSessionSnapshot()).toEqual(SIGNED_OUT);
    expect(mockSecureStore.size).toBe(0);
    expect(getAccessToken()).toBeNull();
  });
});

describe('signOut', () => {
  beforeEach(signInAsRegie);

  it('revokes the session on the server and removes the authorization', async () => {
    await signOut();

    expect(logout).toHaveBeenCalledWith('refresh-1');
    expect(getSessionSnapshot()).toEqual(SIGNED_OUT);
    expect(mockSecureStore.has(GRANT_KEY)).toBe(false);
  });

  it('signs out on the phone even when the server cannot be reached', async () => {
    logout.mockRejectedValueOnce(offline());

    await expect(signOut()).resolves.toBeUndefined();

    expect(getSessionSnapshot()).toEqual(SIGNED_OUT);
    expect(mockSecureStore.size).toBe(0);
    expect(getAccessToken()).toBeNull();
  });
});
