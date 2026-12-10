import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import * as authApi from '@infra/api/authApi';
import { HttpError, HttpNetworkError } from '@infra/api/httpClient';
import type { TokenPair } from '@shared/types';
import {
  getAccessToken,
  getSessionSnapshot,
  refreshAccessToken,
  restoreSession,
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
}));

jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const login = jest.mocked(authApi.login);
const refresh = jest.mocked(authApi.refresh);
const logout = jest.mocked(authApi.logout);

function tokens(n: number): TokenPair {
  return { access_token: `access-${n}`, refresh_token: `refresh-${n}` };
}

function storedRefreshToken(): string | undefined {
  return mockSecureStore.get('auth.refresh_token');
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(async () => {
  logout.mockResolvedValue(undefined);
  await signOut(); // back to a signed-out session between tests
  mockSecureStore.clear();
  jest.clearAllMocks();
  logout.mockResolvedValue(undefined);
});

describe('signIn', () => {
  it('keeps the refresh token in secure storage and the access token in memory', async () => {
    login.mockResolvedValueOnce(tokens(1));

    await signIn('regie@theatre.fr', 'Mot-de-passe-42!');

    expect(getSessionSnapshot()).toEqual({ status: 'signed-in', email: 'regie@theatre.fr' });
    expect(storedRefreshToken()).toBe('refresh-1');
    expect(getAccessToken()).toBe('access-1');
    expect([...mockSecureStore.values()]).not.toContain('access-1');
  });

  it('stays signed out and stores nothing when the server refuses', async () => {
    login.mockRejectedValueOnce(new HttpError(401, '', 'url'));

    await expect(signIn('regie@theatre.fr', 'faux')).rejects.toBeInstanceOf(HttpError);
    expect(getSessionSnapshot()).toEqual({ status: 'signed-out' });
    expect(mockSecureStore.size).toBe(0);
  });
});

describe('restoreSession', () => {
  it('opens on the login screen when nothing is stored', async () => {
    await expect(restoreSession()).resolves.toEqual({ status: 'signed-out' });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('reopens the saved session without waiting for the network', async () => {
    login.mockResolvedValueOnce(tokens(1));
    await signIn('regie@theatre.fr', 'Mot-de-passe-42!');
    const server = deferred<TokenPair>();
    refresh.mockReturnValueOnce(server.promise);

    // The server has not answered yet, the user is already in.
    await expect(restoreSession()).resolves.toEqual({
      status: 'signed-in',
      email: 'regie@theatre.fr',
    });

    server.resolve(tokens(2));
    await refreshAccessToken(); // joins the background check started by restoreSession
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(storedRefreshToken()).toBe('refresh-2');
  });
});

describe('refreshAccessToken', () => {
  beforeEach(async () => {
    login.mockResolvedValueOnce(tokens(1));
    await signIn('regie@theatre.fr', 'Mot-de-passe-42!');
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

  it('signs out when the server rejects the session', async () => {
    refresh.mockRejectedValueOnce(new HttpError(401, '', 'url'));
    const listener = jest.fn();
    const unsubscribe = subscribeSession(listener);

    await expect(refreshAccessToken()).resolves.toBeNull();

    expect(getSessionSnapshot()).toEqual({ status: 'signed-out' });
    expect(mockSecureStore.size).toBe(0);
    expect(listener).toHaveBeenCalled();
    unsubscribe();
  });

  it('keeps the session when offline', async () => {
    refresh.mockRejectedValueOnce(new HttpNetworkError('url', new Error('offline')));

    await expect(refreshAccessToken()).resolves.toBeNull();

    expect(getSessionSnapshot()).toEqual({ status: 'signed-in', email: 'regie@theatre.fr' });
    expect(storedRefreshToken()).toBe('refresh-1');
  });

  it('does not bring the session back if the user signed out during the renewal', async () => {
    const server = deferred<TokenPair>();
    refresh.mockReturnValueOnce(server.promise);

    const renewal = refreshAccessToken();
    await signOut();
    server.resolve(tokens(2));

    await expect(renewal).resolves.toBeNull();
    expect(getSessionSnapshot()).toEqual({ status: 'signed-out' });
    expect(mockSecureStore.size).toBe(0);
    expect(getAccessToken()).toBeNull();
  });
});

describe('signOut', () => {
  it('revokes the session on the server', async () => {
    login.mockResolvedValueOnce(tokens(1));
    await signIn('regie@theatre.fr', 'Mot-de-passe-42!');

    await signOut();

    expect(logout).toHaveBeenCalledWith('refresh-1');
    expect(getSessionSnapshot()).toEqual({ status: 'signed-out' });
  });

  it('signs out on the phone even when the server cannot be reached', async () => {
    login.mockResolvedValueOnce(tokens(1));
    await signIn('regie@theatre.fr', 'Mot-de-passe-42!');
    logout.mockRejectedValueOnce(new HttpNetworkError('url', new Error('offline')));

    await expect(signOut()).resolves.toBeUndefined();

    expect(getSessionSnapshot()).toEqual({ status: 'signed-out' });
    expect(mockSecureStore.size).toBe(0);
    expect(getAccessToken()).toBeNull();
  });
});
