import type { OfflineGrantResponse, OfflineSigningKey, TokenPair } from './types';

/**
 * Raised when data received from the server does not have the expected shape.
 * The message names the faulty field, never its value (it may be a secret).
 */
export class InvalidServerDataError extends Error {
  constructor(field: string) {
    super(`Invalid server data: ${field}`);
    this.name = 'InvalidServerDataError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(record: Record<string, unknown>, key: string, context: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value === '') {
    throw new InvalidServerDataError(`${context}.${key}`);
  }
  return value;
}

/** Validates a /api/auth/login or /api/auth/refresh response. */
export function parseTokenPair(raw: unknown): TokenPair {
  if (!isRecord(raw)) throw new InvalidServerDataError('token_pair');
  return {
    access_token: requireString(raw, 'access_token', 'token_pair'),
    refresh_token: requireString(raw, 'refresh_token', 'token_pair'),
  };
}

/** Validates a /api/auth/offline-grants response. The token itself is checked by its signature. */
export function parseOfflineGrantResponse(raw: unknown): OfflineGrantResponse {
  if (!isRecord(raw)) throw new InvalidServerDataError('offline_grant');
  const device = raw.device;
  if (!isRecord(device)) throw new InvalidServerDataError('offline_grant.device');
  return {
    token: requireString(raw, 'token', 'offline_grant'),
    device_id: requireString(device, 'id', 'offline_grant.device'),
  };
}

/** Keeps the Ed25519 keys of a /.well-known/jwks.json response; fails if there is none. */
export function parseOfflineSigningKeys(raw: unknown): OfflineSigningKey[] {
  if (!isRecord(raw) || !Array.isArray(raw.keys)) throw new InvalidServerDataError('jwks.keys');
  const keys = raw.keys.filter(isRecord).flatMap(key => {
    if (key.kty !== 'OKP' || key.crv !== 'Ed25519') return [];
    if (typeof key.kid !== 'string' || typeof key.x !== 'string') return [];
    return [{ kid: key.kid, x: key.x }];
  });
  if (keys.length === 0) throw new InvalidServerDataError('jwks.keys');
  return keys;
}
