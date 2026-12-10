import { ed25519 } from '@noble/curves/ed25519';

import { OFFLINE_GRANT_AUDIENCE, OFFLINE_GRANT_ISSUER } from '@shared/constants';
import type { OfflineSigningKey } from '@shared/types';

// Test helpers: builds offline authorizations shaped like the backend's (internal/auth/offline.go),
// signed with a fixed test key. Never imported by the app.

export const TEST_KEY_ID = 'offline-test';
export const TEST_DEVICE_ID = 'device::test';
export const TEST_EMAIL = 'regie@theatre.fr';

const TEST_SEED = new Uint8Array(32).fill(7);
const DAY_S = 24 * 60 * 60;

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function asciiBytes(text: string): Uint8Array {
  return Uint8Array.from(text, char => char.charCodeAt(0));
}

function jsonSegment(value: unknown): string {
  return base64Url(asciiBytes(JSON.stringify(value)));
}

export function testSigningKey(seed: Uint8Array = TEST_SEED): OfflineSigningKey {
  return { kid: TEST_KEY_ID, x: base64Url(ed25519.getPublicKey(seed)) };
}

/**
 * A valid authorization by default (issued now, 7 days). `claims` overrides any claim,
 * e.g. `{ exp: nowSeconds() - 60 }` for an expired one.
 */
export function makeTestGrant(
  claims: Record<string, unknown> = {},
  { seed = TEST_SEED, kid = TEST_KEY_ID }: { seed?: Uint8Array; kid?: string } = {},
): string {
  const now = nowSeconds();
  const header = { alg: 'EdDSA', kid, typ: 'JWT' };
  const payload = {
    user_id: 'user-1',
    email: TEST_EMAIL,
    role: 'lumiere',
    assigned_modules: ['lumiere'],
    theatre_id: 'theatre-demo',
    device_id: TEST_DEVICE_ID,
    token_type: 'offline',
    aud: [OFFLINE_GRANT_AUDIENCE],
    exp: now + 7 * DAY_S,
    jti: 'grant-1',
    iat: now,
    iss: OFFLINE_GRANT_ISSUER,
    nbf: now,
    sub: 'user-1',
    ...claims,
  };
  const signingInput = `${jsonSegment(header)}.${jsonSegment(payload)}`;
  const signature = ed25519.sign(asciiBytes(signingInput), seed);
  return `${signingInput}.${base64Url(signature)}`;
}

export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export const DAY_SECONDS = DAY_S;
