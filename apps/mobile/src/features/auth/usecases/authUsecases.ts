import { HttpError, HttpNetworkError, HttpTimeoutError } from '@infra/api/httpClient';
import * as session from '@infra/auth/session';
import { log } from '@infra/logging/log';

export type { SessionSnapshot } from '@infra/auth/session';

const TAG = 'Auth';

// ─────────────────────────────────────────────
// Session state
// ─────────────────────────────────────────────

export function getSessionSnapshot(): session.SessionSnapshot {
  return session.getSessionSnapshot();
}

export function subscribeSession(listener: () => void): () => void {
  return session.subscribeSession(listener);
}

/** Reopens the saved session at startup. Does not wait for the network. */
export function restoreSession(): Promise<session.SessionSnapshot> {
  return session.restoreSession();
}

// ─────────────────────────────────────────────
// Sign in / sign out
// ─────────────────────────────────────────────

/** Returns the message to show if the form cannot be sent, or null if it can. */
export function validateSignInInput(email: string, password: string): string | null {
  if (!email.trim() || !password) return 'Saisissez votre email et votre mot de passe.';
  return null;
}

/** Opens a session. On failure, throws: show `describeSignInError(err)` to the user. */
export async function signIn(email: string, password: string): Promise<void> {
  try {
    await session.signIn(email.trim(), password);
  } catch (err) {
    log.warn(TAG, 'Sign-in failed', err);
    throw err;
  }
}

/** Signs out, even offline. Data stored on the phone is kept. */
export function signOut(): Promise<void> {
  return session.signOut();
}

/** Turns a sign-in failure into a message for the user, in French. */
export function describeSignInError(err: unknown): string {
  if (err instanceof HttpError) {
    if (err.code === 'ACCOUNT_LOCKED') {
      return 'Compte bloqué après plusieurs essais. Réessayez dans 15 minutes.';
    }
    if (err.code === 'EMAIL_NOT_VERIFIED') {
      return 'Confirmez votre adresse email avant de vous connecter.';
    }
    if (err.status === 401) return 'Email ou mot de passe incorrect.';
    if (err.status === 429) return 'Trop de tentatives. Réessayez dans une minute.';
    if (err.status === 400) return 'Email ou mot de passe invalide.';
    if (err.status >= 500) return 'Le serveur rencontre un problème. Réessayez plus tard.';
  }
  if (err instanceof HttpNetworkError || err instanceof HttpTimeoutError) {
    return 'Serveur injoignable. Vérifiez votre connexion et réessayez.';
  }
  return 'La connexion a échoué. Réessayez.';
}
