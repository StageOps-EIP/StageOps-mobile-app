import { describe, expect, it, jest } from '@jest/globals';

import { HttpError, HttpNetworkError, HttpTimeoutError } from '@infra/api/httpClient';
import * as session from '@infra/auth/session';
import {
  describeSignedOutReason,
  describeSignInError,
  signIn,
  validateSignInInput,
} from './authUsecases';

jest.mock('@infra/auth/session', () => ({ signIn: jest.fn() }));
jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

function httpError(status: number, code?: string): HttpError {
  const body = code ? JSON.stringify({ error: { code, message: '' } }) : '';
  return new HttpError(status, body, 'http://api.test/api/auth/login');
}

describe('validateSignInInput', () => {
  it('accepts a filled form', () => {
    expect(validateSignInInput('regie@theatre.fr', 'secret')).toBeNull();
  });

  it('asks for both fields', () => {
    expect(validateSignInInput('   ', 'secret')).toBe(
      'Saisissez votre email et votre mot de passe.',
    );
    expect(validateSignInInput('regie@theatre.fr', '')).not.toBeNull();
  });
});

describe('signIn', () => {
  it('removes the spaces around the email, not around the password', async () => {
    jest.mocked(session.signIn).mockResolvedValueOnce(undefined);

    await signIn('  regie@theatre.fr ', ' secret ');

    expect(session.signIn).toHaveBeenCalledWith('regie@theatre.fr', ' secret ');
  });
});

describe('describeSignInError', () => {
  it.each([
    [httpError(401, 'INVALID_CREDENTIALS'), 'Email ou mot de passe incorrect.'],
    [
      httpError(429, 'ACCOUNT_LOCKED'),
      'Compte bloqué après plusieurs essais. Réessayez dans 15 minutes.',
    ],
    [httpError(429, 'RATE_LIMIT_EXCEEDED'), 'Trop de tentatives. Réessayez dans une minute.'],
    [
      httpError(403, 'EMAIL_NOT_VERIFIED'),
      'Confirmez votre adresse email avant de vous connecter.',
    ],
    [httpError(400, 'VALIDATION_ERROR'), 'Email ou mot de passe invalide.'],
    [httpError(503), 'Le serveur rencontre un problème. Réessayez plus tard.'],
    [
      new HttpNetworkError('url', new Error('offline')),
      'Serveur injoignable. Vérifiez votre connexion et réessayez.',
    ],
    [
      new HttpTimeoutError('url', 15_000),
      'Serveur injoignable. Vérifiez votre connexion et réessayez.',
    ],
    [new Error('anything else'), 'La connexion a échoué. Réessayez.'],
  ])('explains %p to the user', (err, message) => {
    expect(describeSignInError(err)).toBe(message);
  });
});

describe('describeSignedOutReason', () => {
  it('explains why the app signed the user out by itself', () => {
    expect(describeSignedOutReason('offline-access-expired')).toBe(
      'Votre accès hors ligne a expiré (7 jours au plus). Reconnectez-vous avec du réseau.',
    );
    expect(describeSignedOutReason('session-rejected')).toBe(
      'Votre session a expiré ou a été fermée. Reconnectez-vous.',
    );
  });

  it('says nothing after a normal sign-out', () => {
    expect(describeSignedOutReason(null)).toBeNull();
  });
});
