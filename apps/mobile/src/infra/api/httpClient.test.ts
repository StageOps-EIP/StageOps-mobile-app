import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  get,
  HttpError,
  HttpNetworkError,
  post,
  setAuthTokenProvider,
  type AuthTokenProvider,
} from './httpClient';

jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const ENDPOINT = 'http://api.test/api/projects';

function reply(status: number, body: unknown = {}) {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
    json: async () => JSON.parse(text) as unknown,
  };
}

const fetchMock = jest.fn<(url: string, init: RequestInit) => Promise<unknown>>();

function sentAuthorization(call: number): string | undefined {
  const init = fetchMock.mock.calls[call][1];
  return (init.headers as Record<string, string>).Authorization;
}

function provider(token: string | null, renewed: string | null) {
  return {
    getAccessToken: jest.fn<AuthTokenProvider['getAccessToken']>(() => token),
    refreshAccessToken: jest.fn<AuthTokenProvider['refreshAccessToken']>(async () => renewed),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  setAuthTokenProvider(null);
});

describe('Authorization header', () => {
  it('sends the access token of the session', async () => {
    setAuthTokenProvider(provider('access-1', null));
    fetchMock.mockResolvedValueOnce(reply(200, { ok: true }));

    await expect(get(ENDPOINT)).resolves.toEqual({ ok: true });
    expect(sentAuthorization(0)).toBe('Bearer access-1');
  });

  it('is not sent on routes that opt out (login, refresh, logout)', async () => {
    setAuthTokenProvider(provider('access-1', null));
    fetchMock.mockResolvedValueOnce(reply(200));

    await post(ENDPOINT, { email: 'a@b.c' }, { auth: false });
    expect(sentAuthorization(0)).toBeUndefined();
  });

  it('gets a token first when the session has none in memory (app just started)', async () => {
    const session = provider(null, 'access-2');
    setAuthTokenProvider(session);
    fetchMock.mockResolvedValueOnce(reply(200));

    await get(ENDPOINT);
    expect(session.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(sentAuthorization(0)).toBe('Bearer access-2');
  });
});

describe('expired access token', () => {
  it('renews the token once on a 401 and retries the request', async () => {
    const session = provider('expired', 'access-2');
    setAuthTokenProvider(session);
    fetchMock.mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(200, { n: 1 }));

    await expect(get(ENDPOINT)).resolves.toEqual({ n: 1 });
    expect(session.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(sentAuthorization(1)).toBe('Bearer access-2');
  });

  it('gives up with the 401 when the session cannot be renewed', async () => {
    setAuthTokenProvider(provider('expired', null));
    fetchMock.mockResolvedValueOnce(reply(401));

    await expect(get(ENDPOINT)).rejects.toMatchObject({ name: 'HttpError', status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries only once, even if the server refuses the new token too', async () => {
    setAuthTokenProvider(provider('expired', 'access-2'));
    fetchMock.mockResolvedValue(reply(401));

    await expect(get(ENDPOINT)).rejects.toBeInstanceOf(HttpError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('errors', () => {
  it('exposes the backend error code', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(429, { error: { code: 'ACCOUNT_LOCKED', message: 'Compte bloqué' } }),
    );

    await expect(get(ENDPOINT)).rejects.toMatchObject({ status: 429, code: 'ACCOUNT_LOCKED' });
  });

  it('reports an unreachable server as a network error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));

    await expect(get(ENDPOINT)).rejects.toBeInstanceOf(HttpNetworkError);
  });
});
