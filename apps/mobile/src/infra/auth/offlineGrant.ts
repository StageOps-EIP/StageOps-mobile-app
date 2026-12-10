import { ed25519 } from '@noble/curves/ed25519';

import { CLOCK_SKEW_MS, OFFLINE_GRANT_AUDIENCE, OFFLINE_GRANT_ISSUER } from '@shared/constants';
import type { OfflineSigningKey } from '@shared/types';

// Checks, without network, the offline authorization signed by the server: a JWT signed with
// Ed25519 (backend internal/auth/offline.go). Pure functions: no storage, no clock of their own.

export type GrantRejection =
  | 'missing'
  | 'malformed'
  | 'wrong-key'
  | 'bad-signature'
  | 'wrong-type'
  | 'wrong-issuer'
  | 'wrong-audience'
  | 'wrong-device'
  | 'wrong-user'
  | 'not-yet-valid'
  | 'expired';

export type GrantCheck =
  | { valid: true; expiresAt: number }
  | { valid: false; reason: GrantRejection };

export interface ExpectedGrant {
  /** Device the authorization was issued for. */
  deviceId: string;
  /** Email of the signed-in user (compared without case). */
  email: string;
  /** Current time, epoch ms. */
  now: number;
}

function reject(reason: GrantRejection): GrantCheck {
  return { valid: false, reason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** base64url → "binary string" (one character per byte). Throws on invalid input. */
function base64UrlToBinary(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  return atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
}

function binaryToBytes(binary: string): Uint8Array {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Decodes a base64url JSON segment, UTF-8 included. Throws on invalid input. */
function decodeJsonSegment(segment: string): unknown {
  const binary = base64UrlToBinary(segment);
  const percentEncoded = Array.from(
    binary,
    char => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`,
  ).join('');
  return JSON.parse(decodeURIComponent(percentEncoded));
}

/** Identifier of the key that signed the authorization, to pick it in the JWKS. */
export function readGrantKeyId(token: string): string | null {
  try {
    const header = decodeJsonSegment(token.split('.')[0]);
    return isRecord(header) && typeof header.kid === 'string' ? header.kid : null;
  } catch {
    return null;
  }
}

/** Says whether the authorization is authentic, meant for this phone and user, and still valid. */
export function checkOfflineGrant(
  token: string,
  key: OfflineSigningKey,
  expected: ExpectedGrant,
): GrantCheck {
  const parts = token.split('.');
  if (parts.length !== 3) return reject('malformed');

  let header: unknown;
  let claims: unknown;
  let signature: Uint8Array;
  let publicKey: Uint8Array;
  try {
    header = decodeJsonSegment(parts[0]);
    claims = decodeJsonSegment(parts[1]);
    signature = binaryToBytes(base64UrlToBinary(parts[2]));
    publicKey = binaryToBytes(base64UrlToBinary(key.x));
  } catch {
    return reject('malformed');
  }

  if (!isRecord(header) || header.alg !== 'EdDSA' || header.kid !== key.kid) {
    return reject('wrong-key');
  }

  // The signed content is the first two segments as they are, ASCII only (base64url).
  const signedContent = binaryToBytes(`${parts[0]}.${parts[1]}`);
  let authentic = false;
  try {
    authentic = ed25519.verify(signature, signedContent, publicKey);
  } catch {
    authentic = false;
  }
  if (!authentic) return reject('bad-signature');

  if (!isRecord(claims)) return reject('malformed');
  if (claims.token_type !== 'offline') return reject('wrong-type');
  if (claims.iss !== OFFLINE_GRANT_ISSUER) return reject('wrong-issuer');

  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(OFFLINE_GRANT_AUDIENCE)) return reject('wrong-audience');

  if (claims.device_id !== expected.deviceId) return reject('wrong-device');
  if (
    typeof claims.email !== 'string' ||
    claims.email.trim().toLowerCase() !== expected.email.trim().toLowerCase()
  ) {
    return reject('wrong-user');
  }

  // JWT dates are in seconds.
  if (typeof claims.exp !== 'number' || typeof claims.nbf !== 'number') return reject('malformed');
  if (expected.now < claims.nbf * 1000 - CLOCK_SKEW_MS) return reject('not-yet-valid');
  const expiresAt = claims.exp * 1000;
  if (expected.now >= expiresAt) return reject('expired');

  return { valid: true, expiresAt };
}
