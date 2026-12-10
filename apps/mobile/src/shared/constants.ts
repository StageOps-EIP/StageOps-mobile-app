// ─────────────────────────────────────────────
// API
// ─────────────────────────────────────────────

/**
 * Backend base URL. Override via EXPO_PUBLIC_API_URL in .env.
 * No trailing slash.
 */
export const API_BASE_URL: string = (
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000'
).replace(/\/$/, '');

/** Default request timeout (ms). */
export const HTTP_TIMEOUT_MS = 15_000;

// ─────────────────────────────────────────────
// Offline authorization (backend /api/auth/offline-grants)
// ─────────────────────────────────────────────

/** Must match the backend's JWT_ISSUER and OFFLINE_AUDIENCE (their default values). */
export const OFFLINE_GRANT_ISSUER = 'stageops-api';
export const OFFLINE_GRANT_AUDIENCE = 'stageops-offline';

/** When online, a new authorization is requested once the current one has less than this left. */
export const OFFLINE_GRANT_RENEW_BEFORE_MS = 2 * 24 * 60 * 60_000; // 2 days

/** Tolerated gap between the phone's clock and the server's when checking the start date. */
export const CLOCK_SKEW_MS = 5 * 60_000;

// ─────────────────────────────────────────────
// Data
// ─────────────────────────────────────────────

/** Every local equipment and incident belongs to this project until project selection exists. */
export const DEMO_PROJECT_ID = 'demo-project';

// ─────────────────────────────────────────────
// Sync
// ─────────────────────────────────────────────

/** Maximum number of outbox events pushed per batch. */
export const SYNC_BATCH_SIZE = 50;

/** Maximum per-event push retry attempts before marking it FAILED. */
export const SYNC_MAX_EVENT_ATTEMPTS = 5;

/** Base delay for exponential backoff (ms). */
export const SYNC_BACKOFF_BASE_MS = 2_000;

/** Ceiling for backoff delay (ms). */
export const SYNC_BACKOFF_MAX_MS = 5 * 60_000; // 5 min
