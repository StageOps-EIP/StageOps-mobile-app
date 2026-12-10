import { HTTP_TIMEOUT_MS } from '@shared/constants';
import { log } from '@infra/logging/log';

const TAG = 'HTTP';

// ─────────────────────────────────────────────
// Error types
// ─────────────────────────────────────────────

/**
 * Raised when the server returns a non-2xx status.
 */
export class HttpError extends Error {
  /** Backend error code (`{"error": {"code": ...}}`), or null if the body has none. */
  public readonly code: string | null;

  constructor(
    public readonly status: number,
    public readonly body: string,
    url: string,
  ) {
    super(`HTTP ${status} at ${url}`);
    this.name = 'HttpError';
    this.code = readErrorCode(body);
  }
}

/**
 * Raised when the request times out.
 */
export class HttpTimeoutError extends Error {
  constructor(url: string, timeoutMs: number) {
    super(`Request to ${url} timed out after ${timeoutMs}ms`);
    this.name = 'HttpTimeoutError';
  }
}

/**
 * Raised when the server cannot be reached at all (no network, wrong address, server down).
 */
export class HttpNetworkError extends Error {
  constructor(url: string, cause: unknown) {
    super(`Network error at ${url}: ${(cause as Error)?.message ?? String(cause)}`);
    this.name = 'HttpNetworkError';
  }
}

function readErrorCode(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const error = (parsed as { error?: unknown }).error;
    if (typeof error !== 'object' || error === null) return null;
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────
// Authentication
// ─────────────────────────────────────────────

/**
 * Supplies the access token for the Authorization header. Registered by the session
 * (`@infra/auth/session`) at startup, so this client never depends on it directly.
 */
export interface AuthTokenProvider {
  getAccessToken(): string | null;
  /** Gets a new access token, or null when the session cannot be renewed right now. */
  refreshAccessToken(): Promise<string | null>;
}

let _authProvider: AuthTokenProvider | null = null;

export function setAuthTokenProvider(provider: AuthTokenProvider | null): void {
  _authProvider = provider;
}

// ─────────────────────────────────────────────
// Core fetch wrapper
// ─────────────────────────────────────────────

interface FetchOptions extends Omit<RequestInit, 'signal'> {
  /** Request timeout in ms. Defaults to HTTP_TIMEOUT_MS. */
  timeoutMs?: number;
  /**
   * Sends the session's access token and renews it once on a 401. Defaults to true.
   * The login, refresh and logout routes set it to false: they authenticate by their body.
   */
  auth?: boolean;
}

async function fetchOnce<T>(
  url: string,
  options: Omit<FetchOptions, 'auth'>,
  accessToken: string | null,
): Promise<T> {
  const { timeoutMs = HTTP_TIMEOUT_MS, ...init } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const start = Date.now();
  try {
    log.debug(TAG, `→ ${init.method ?? 'GET'} ${url}`);

    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          ...init.headers,
        },
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw new HttpTimeoutError(url, timeoutMs);
      throw new HttpNetworkError(url, err);
    }

    const elapsed = Date.now() - start;
    log.debug(TAG, `← ${res.status} ${url} (${elapsed}ms)`);

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new HttpError(res.status, body, url);
    }

    // 204 No Content → return empty object
    if (res.status === 204) return {} as T;

    return (await res.json()) as T;
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new HttpTimeoutError(url, timeoutMs);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const { auth = true, ...rest } = options;
  const provider = _authProvider;
  if (!auth || !provider) return fetchOnce<T>(url, rest, null);

  const token = provider.getAccessToken() ?? (await provider.refreshAccessToken());
  try {
    return await fetchOnce<T>(url, rest, token);
  } catch (err) {
    // The access token expired (15 min) or was revoked: renew it once, then retry once.
    if (!(err instanceof HttpError) || err.status !== 401) throw err;
    const renewed = await provider.refreshAccessToken();
    if (!renewed) throw err;
    return fetchOnce<T>(url, rest, renewed);
  }
}

// ─────────────────────────────────────────────
// Public helpers
// ─────────────────────────────────────────────

export async function get<T>(url: string, options?: FetchOptions): Promise<T> {
  return fetchJson<T>(url, { ...options, method: 'GET' });
}

export async function post<T>(url: string, body: unknown, options?: FetchOptions): Promise<T> {
  return fetchJson<T>(url, {
    ...options,
    method: 'POST',
    body: JSON.stringify(body),
  });
}
