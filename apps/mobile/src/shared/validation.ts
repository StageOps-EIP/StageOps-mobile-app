import type { TokenPair } from './types';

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
