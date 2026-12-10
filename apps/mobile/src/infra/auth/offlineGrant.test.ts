import { describe, expect, it } from '@jest/globals';

import { checkOfflineGrant, readGrantKeyId } from './offlineGrant';
import {
  makeTestGrant,
  nowSeconds,
  TEST_DEVICE_ID,
  TEST_EMAIL,
  TEST_KEY_ID,
  testSigningKey,
} from './offlineGrant.testUtils';

const KEY = testSigningKey();

function check(token: string, overrides: { deviceId?: string; email?: string; now?: number } = {}) {
  return checkOfflineGrant(token, KEY, {
    deviceId: TEST_DEVICE_ID,
    email: TEST_EMAIL,
    now: Date.now(),
    ...overrides,
  });
}

describe('checkOfflineGrant', () => {
  it('accepts an authorization signed by the server, for this phone and user', () => {
    const exp = nowSeconds() + 3600;

    expect(check(makeTestGrant({ exp }))).toEqual({ valid: true, expiresAt: exp * 1000 });
  });

  it('refuses an expired authorization', () => {
    const token = makeTestGrant({ exp: nowSeconds() - 1 });

    expect(check(token)).toEqual({ valid: false, reason: 'expired' });
  });

  it('refuses it when the phone clock is moved past the end date', () => {
    const token = makeTestGrant({ exp: nowSeconds() + 3600 });

    expect(check(token, { now: Date.now() + 2 * 3600_000 })).toMatchObject({ reason: 'expired' });
  });

  it('refuses an authorization whose content was changed (here: end date pushed back)', () => {
    const [header, , signature] = makeTestGrant().split('.');
    const [, forgedPayload] = makeTestGrant({ exp: nowSeconds() + 365 * 24 * 3600 }).split('.');

    expect(check(`${header}.${forgedPayload}.${signature}`)).toEqual({
      valid: false,
      reason: 'bad-signature',
    });
  });

  it('refuses an authorization signed with another key', () => {
    const token = makeTestGrant({}, { seed: new Uint8Array(32).fill(9) });

    expect(check(token)).toMatchObject({ reason: 'bad-signature' });
  });

  it('refuses an authorization issued for another phone or another user', () => {
    expect(check(makeTestGrant({ device_id: 'device::other' }))).toMatchObject({
      reason: 'wrong-device',
    });
    expect(check(makeTestGrant({ email: 'autre@theatre.fr' }))).toMatchObject({
      reason: 'wrong-user',
    });
  });

  it('compares emails without case, as the server stores them in lower case', () => {
    expect(check(makeTestGrant(), { email: '  Regie@Theatre.FR ' })).toMatchObject({
      valid: true,
    });
  });

  it('refuses a token that is not an offline authorization', () => {
    expect(check(makeTestGrant({ token_type: 'access' }))).toMatchObject({ reason: 'wrong-type' });
    expect(check(makeTestGrant({ aud: ['stageops-clients'] }))).toMatchObject({
      reason: 'wrong-audience',
    });
    expect(check(makeTestGrant({ iss: 'someone-else' }))).toMatchObject({
      reason: 'wrong-issuer',
    });
  });

  it('accepts an audience given as a single string', () => {
    expect(check(makeTestGrant({ aud: 'stageops-offline' }))).toMatchObject({ valid: true });
  });

  it('tolerates a phone clock a little behind the server, not much', () => {
    const issuedIn2Minutes = makeTestGrant({ nbf: nowSeconds() + 120 });
    const issuedIn1Hour = makeTestGrant({ nbf: nowSeconds() + 3600 });

    expect(check(issuedIn2Minutes)).toMatchObject({ valid: true });
    expect(check(issuedIn1Hour)).toMatchObject({ reason: 'not-yet-valid' });
  });

  it('refuses a token signed by a key with another identifier', () => {
    expect(check(makeTestGrant({}, { kid: 'offline-old' }))).toMatchObject({
      reason: 'wrong-key',
    });
  });

  it('refuses garbage', () => {
    expect(check('not-a-token')).toMatchObject({ reason: 'malformed' });
    expect(check('a.b.c')).toMatchObject({ reason: 'malformed' });
  });
});

describe('readGrantKeyId', () => {
  it('reads the key identifier from the header', () => {
    expect(readGrantKeyId(makeTestGrant())).toBe(TEST_KEY_ID);
    expect(readGrantKeyId('garbage')).toBeNull();
  });
});
