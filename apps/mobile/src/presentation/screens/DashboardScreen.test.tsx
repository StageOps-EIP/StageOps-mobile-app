import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import type { TabScreenProps } from '@presentation/navigation/types';
import {
  getDashboardStats,
  getRecentIncidents,
} from '@features/dashboard/usecases/dashboardUsecases';
import { DashboardScreen } from './DashboardScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// The tab is focused once, on mount.
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});
jest.mock('@features/sync/ui/SyncStatusBanner', () => ({ SyncStatusBanner: () => null }));
jest.mock('@features/dashboard/usecases/dashboardUsecases', () => ({
  getDashboardStats: jest.fn(),
  getRecentIncidents: jest.fn(),
}));

// Without Babel's transform cache (CI), the first render loads React Native modules slowly.
jest.setTimeout(30_000);

const mockStats = jest.mocked(getDashboardStats);
const mockRecent = jest.mocked(getRecentIncidents);

const NO_INCIDENT = 'Aucun incident ces dernières 24 h';

const props = { navigation: { navigate: jest.fn() } } as unknown as TabScreenProps<'Dashboard'>;

beforeEach(() => {
  jest.clearAllMocks();
  mockStats.mockResolvedValue({ hs: 0, aVerifier: 0, operationnels: 0, openIncidents: 0 });
  mockRecent.mockResolvedValue([]);
});

describe('DashboardScreen', () => {
  it('shows the error without claiming there is no incident', async () => {
    mockStats.mockRejectedValue(new Error('Lecture impossible'));
    await render(<DashboardScreen {...props} />);

    expect(await screen.findByText('Lecture impossible')).toBeTruthy();
    expect(screen.queryByText(NO_INCIDENT)).toBeNull();
  });

  it('says there is no incident when the list is really empty', async () => {
    await render(<DashboardScreen {...props} />);

    expect(await screen.findByText(NO_INCIDENT)).toBeTruthy();
  });
});
