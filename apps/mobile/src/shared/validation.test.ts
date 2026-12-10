import { describe, expect, it } from '@jest/globals';

import { InvalidServerDataError, parseTokenPair } from './validation';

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
