import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { RootStackScreenProps } from '@presentation/navigation/types';
import { fetchEquipmentById } from '@features/inventory/usecases/inventoryUsecases';
import type { Equipment } from '@shared/types';
import { EQUIPMENT_LOAD_ERROR, EquipmentDetailsScreen } from './EquipmentDetailsScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// The screen is focused once, on mount.
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});
jest.mock('@features/inventory/usecases/inventoryUsecases', () => ({
  fetchEquipmentById: jest.fn(),
  updateEquipmentStatus: jest.fn(),
}));
jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// Without Babel's transform cache (CI), the first render loads React Native modules slowly.
jest.setTimeout(30_000);

const mockFetch = jest.mocked(fetchEquipmentById);

const NOT_FOUND = 'Équipement introuvable';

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

const props = {
  navigation: { navigate: jest.fn() },
  route: {
    key: 'EquipmentDetails-1',
    name: 'EquipmentDetails',
    params: { equipmentId: 'equip-1' },
  },
} as unknown as RootStackScreenProps<'EquipmentDetails'>;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('EquipmentDetailsScreen', () => {
  it('shows a load error (not "introuvable"), then retries', async () => {
    mockFetch.mockRejectedValueOnce(new Error('SQLITE_BUSY')).mockResolvedValueOnce(LYRE);
    await render(<EquipmentDetailsScreen {...props} />);

    expect(await screen.findByText(EQUIPMENT_LOAD_ERROR)).toBeTruthy();
    expect(screen.queryByText(NOT_FOUND)).toBeNull();

    await fireEvent.press(screen.getByLabelText("Réessayer de charger l'équipement"));

    expect(await screen.findByText('Lyre face jardin')).toBeTruthy();
    expect(screen.queryByText(EQUIPMENT_LOAD_ERROR)).toBeNull();
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('says "introuvable" when the equipment does not exist', async () => {
    mockFetch.mockResolvedValue(null);
    await render(<EquipmentDetailsScreen {...props} />);

    expect(await screen.findByText(NOT_FOUND)).toBeTruthy();
    expect(screen.queryByText(EQUIPMENT_LOAD_ERROR)).toBeNull();
  });
});
