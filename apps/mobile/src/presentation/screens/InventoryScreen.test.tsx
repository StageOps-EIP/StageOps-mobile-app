import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { TabScreenProps } from '@presentation/navigation/types';
import { getFilteredEquipment } from '@features/inventory/usecases/inventoryUsecases';
import type { Equipment } from '@shared/types';
import { INVENTORY_LOAD_ERROR, InventoryScreen } from './InventoryScreen';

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
jest.mock('@features/inventory/usecases/inventoryUsecases', () => ({
  getFilteredEquipment: jest.fn(),
  EMPTY_FILTER: { search: '', status: null, module: null },
}));
jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// Without Babel's transform cache (CI), the first render loads React Native modules slowly.
jest.setTimeout(30_000);

const mockGetFiltered = jest.mocked(getFilteredEquipment);

const EMPTY_TEXT = 'Aucun équipement trouvé';

const LYRE: Equipment = {
  id: 'equip-1',
  project_id: 'project-1',
  module: 'lighting',
  name: 'Lyre face jardin',
  kind: 'moving-head',
  qr_code: null,
  status: 'ok',
  location: 'Grill',
  zone: null,
  responsible_person: null,
  last_check: null,
  available_from: null,
  available_to: null,
  dmx_universe: null,
  dmx_address: null,
  dmx_channels: null,
  notes: null,
  created_at: 0,
  updated_at: 0,
  deleted_at: null,
};

const props = { navigation: { navigate: jest.fn() } } as unknown as TabScreenProps<'Inventory'>;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('InventoryScreen', () => {
  it('shows an error distinct from the empty list, then retries', async () => {
    mockGetFiltered.mockRejectedValueOnce(new Error('SQLITE_BUSY')).mockResolvedValueOnce([LYRE]);
    await render(<InventoryScreen {...props} />);

    expect(await screen.findByText(INVENTORY_LOAD_ERROR)).toBeTruthy();
    expect(screen.queryByText(EMPTY_TEXT)).toBeNull();
    expect(screen.getByText('—')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Réessayer de charger l'inventaire"));

    expect(await screen.findByText('Lyre face jardin')).toBeTruthy();
    expect(screen.queryByText(INVENTORY_LOAD_ERROR)).toBeNull();
    expect(screen.getByText('1 équipement')).toBeTruthy();
  });

  it('shows the empty state without any error when there is no equipment', async () => {
    mockGetFiltered.mockResolvedValue([]);
    await render(<InventoryScreen {...props} />);

    expect(await screen.findByText(EMPTY_TEXT)).toBeTruthy();
    expect(screen.queryByText(INVENTORY_LOAD_ERROR)).toBeNull();
    expect(screen.queryByLabelText("Réessayer de charger l'inventaire")).toBeNull();
    expect(screen.getByText('0 équipements')).toBeTruthy();
  });
});
