import { describe, expect, it } from '@jest/globals';

import {
  InvalidServerDataError,
  parseOfflineGrantResponse,
  parseOfflineSigningKeys,
  parseTokenPair,
} from './validation';

describe('parseTokenPair', () => {
  it('keeps the two tokens of a login response and ignores the other fields', () => {
    const raw = {
      access_token: 'access-1',
      refresh_token: 'refresh-1',
      token_type: 'Bearer',
      expires_in: 900,
      token: 'access-1',
    };

    expect(parseTokenPair(raw)).toEqual({ access_token: 'access-1', refresh_token: 'refresh-1' });
  });

  it('rejects a response without refresh token, naming the field but not the values', () => {
    expect(() => parseTokenPair({ access_token: 'secret-access' })).toThrow(
      new InvalidServerDataError('token_pair.refresh_token'),
    );
  });

  it('rejects an empty token and a response that is not an object', () => {
    expect(() => parseTokenPair({ access_token: '', refresh_token: 'r' })).toThrow(
      InvalidServerDataError,
    );
    expect(() => parseTokenPair(null)).toThrow(InvalidServerDataError);
    expect(() => parseTokenPair(['access', 'refresh'])).toThrow(InvalidServerDataError);
  });
});

describe('parseOfflineGrantResponse', () => {
  it('keeps the authorization and the device it was issued for', () => {
    const raw = {
      token: 'a.b.c',
      device: {
        id: 'device::1',
        name: 'StageOps mobile (ios)',
        created_at: '2026-12-10T08:00:00Z',
      },
      expires_at: '2026-12-17T08:00:00Z',
    };

    expect(parseOfflineGrantResponse(raw)).toEqual({ token: 'a.b.c', device_id: 'device::1' });
  });

  it('rejects a response without device', () => {
    expect(() => parseOfflineGrantResponse({ token: 'a.b.c' })).toThrow(
      new InvalidServerDataError('offline_grant.device'),
    );
  });
});

describe('parseOfflineSigningKeys', () => {
  it('keeps only the Ed25519 keys', () => {
    const raw = {
      keys: [
        { kty: 'OKP', crv: 'Ed25519', use: 'sig', alg: 'EdDSA', kid: 'offline-1', x: 'abc' },
        { kty: 'RSA', kid: 'rsa-1', n: '...', e: 'AQAB' },
      ],
    };

    expect(parseOfflineSigningKeys(raw)).toEqual([{ kid: 'offline-1', x: 'abc' }]);
  });

  it('rejects a key set without usable key', () => {
    expect(() => parseOfflineSigningKeys({ keys: [] })).toThrow(InvalidServerDataError);
    expect(() => parseOfflineSigningKeys({})).toThrow(InvalidServerDataError);
  });
});
