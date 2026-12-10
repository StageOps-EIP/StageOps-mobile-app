import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as SQLite from 'expo-sqlite';

import { getDatabase, openDatabase } from './db';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const mockOpen = jest.mocked(SQLite.openDatabaseAsync);

function fakeDb(execAsync: () => Promise<void>) {
  return { execAsync: jest.fn(execAsync), closeAsync: jest.fn(async () => undefined) };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('openDatabase', () => {
  it('closes the database and keeps nothing when the setup fails, so a retry reopens it', async () => {
    const broken = fakeDb(async () => {
      throw new Error('disk I/O error');
    });
    const healthy = fakeDb(async () => undefined);
    mockOpen
      .mockResolvedValueOnce(broken as unknown as SQLite.SQLiteDatabase)
      .mockResolvedValueOnce(healthy as unknown as SQLite.SQLiteDatabase);

    await expect(openDatabase()).rejects.toThrow('disk I/O error');
    expect(broken.closeAsync).toHaveBeenCalledTimes(1);
    expect(() => getDatabase()).toThrow('Database not initialized');

    await expect(openDatabase()).resolves.toBe(healthy);
    expect(mockOpen).toHaveBeenCalledTimes(2);
    expect(getDatabase()).toBe(healthy);

    // Once open, the same instance is reused.
    await expect(openDatabase()).resolves.toBe(healthy);
    expect(mockOpen).toHaveBeenCalledTimes(2);
  });
});
