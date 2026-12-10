import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { openDatabase } from '@infra/db/db';
import { migrate } from '@infra/db/migrations';
import { seedIfEmpty } from '@infra/db/seed';
import { log } from '@infra/logging/log';
import { restoreSession } from '@features/auth/usecases/authUsecases';
import { AppProviders } from './AppProviders';

jest.mock('@infra/db/db', () => ({ openDatabase: jest.fn() }));
jest.mock('@infra/db/migrations', () => ({ migrate: jest.fn() }));
jest.mock('@infra/db/seed', () => ({ seedIfEmpty: jest.fn() }));
jest.mock('@features/auth/usecases/authUsecases', () => ({
  restoreSession: jest.fn(),
  revalidateSession: jest.fn(),
}));
jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// Without Babel's transform cache (CI), the first render loads React Native modules slowly.
jest.setTimeout(30_000);

const mockOpen = jest.mocked(openDatabase);
const mockMigrate = jest.mocked(migrate);
const mockSeed = jest.mocked(seedIfEmpty);
const mockRestore = jest.mocked(restoreSession);

const ERROR_TITLE = 'Impossible de démarrer StageOps';
const APP_CONTENT = "Contenu de l'app";

function renderApp() {
  return render(
    <AppProviders>
      <Text>{APP_CONTENT}</Text>
    </AppProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOpen.mockResolvedValue({} as Awaited<ReturnType<typeof openDatabase>>);
  mockMigrate.mockResolvedValue(undefined);
  mockSeed.mockResolvedValue(undefined);
  mockRestore.mockResolvedValue({ status: 'signed-out', reason: null });
});

describe('AppProviders', () => {
  it('shows the app once the startup sequence succeeds', async () => {
    await renderApp();

    expect(await screen.findByText(APP_CONTENT)).toBeTruthy();
    expect(screen.queryByText(ERROR_TITLE)).toBeNull();
    expect(mockRestore).toHaveBeenCalledTimes(1);
  });

  it('shows an error screen when the database cannot be opened, then retries', async () => {
    mockOpen.mockRejectedValueOnce(new Error('disk I/O error'));
    await renderApp();

    expect(await screen.findByText(ERROR_TITLE)).toBeTruthy();
    expect(screen.queryByText(APP_CONTENT)).toBeNull();
    expect(log.error).toHaveBeenCalledWith('AppProviders', 'Startup failed', expect.any(Error));
    expect(mockRestore).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Réessayer le démarrage'));

    expect(await screen.findByText(APP_CONTENT)).toBeTruthy();
    expect(screen.queryByText(ERROR_TITLE)).toBeNull();
    expect(mockOpen).toHaveBeenCalledTimes(2);
    expect(mockRestore).toHaveBeenCalledTimes(1);
  });

  it('shows the error screen when a migration fails', async () => {
    mockMigrate.mockRejectedValueOnce(new Error('Unknown V1 value'));
    await renderApp();

    expect(await screen.findByText(ERROR_TITLE)).toBeTruthy();
    expect(mockSeed).not.toHaveBeenCalled();
    expect(screen.queryByText(APP_CONTENT)).toBeNull();
  });
});
