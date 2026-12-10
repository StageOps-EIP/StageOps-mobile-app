import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { TabParamList, TabScreenProps } from '@presentation/navigation/types';
import {
  createIncident,
  listEquipmentOptions,
} from '@features/incidents/usecases/incidentUsecases';
import type { Equipment, Incident } from '@shared/types';
import { IncidentCreateScreen } from './IncidentCreateScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@features/incidents/usecases/incidentUsecases', () => ({
  createIncident: jest.fn(),
  listEquipmentOptions: jest.fn(),
}));
jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// Without Babel's transform cache (CI), the first render transforms the React Native
// modules it loads (Modal, FlatList, KeyboardAvoidingView…): about 7 s, above Jest's 5 s.
jest.setTimeout(30_000);

const mockCreate = jest.mocked(createIncident);
const mockList = jest.mocked(listEquipmentOptions);

function equipment(id: string, name: string): Equipment {
  return {
    id,
    project_id: 'project-1',
    module: 'lighting',
    name,
    kind: 'fixed',
    qr_code: null,
    status: 'ok',
    location: null,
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
}

type Props = TabScreenProps<'IncidentCreate'>;
type Params = TabParamList['IncidentCreate'];

const navigation = { navigate: jest.fn(), setParams: jest.fn() };

function props(params: Params): Props {
  return {
    navigation,
    route: { key: 'IncidentCreate-1', name: 'IncidentCreate', params },
  } as unknown as Props;
}

const FIELD = "Choisir l'équipement concerné";
const TITLE = "Titre de l'incident";

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockList.mockResolvedValue([equipment('equip-a', 'Découpe A'), equipment('equip-b', 'PAR B')]);
});

describe('IncidentCreateScreen', () => {
  it('empties the form and clears the prefill after a successful submit', async () => {
    mockCreate.mockResolvedValue({} as Incident);
    const view = await render(
      <IncidentCreateScreen
        {...props({ equipmentId: 'equip-a', module: 'lighting', openedAt: 1 })}
      />,
    );
    expect(await screen.findByText('Découpe A')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText(TITLE), 'Lampe grillée');
    await fireEvent.press(screen.getByLabelText("Enregistrer l'incident"));

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Lampe grillée', equipment_id: 'equip-a' }),
    );
    expect(navigation.setParams).toHaveBeenCalledWith({
      equipmentId: undefined,
      module: undefined,
      openedAt: undefined,
    });
    expect(navigation.navigate).toHaveBeenCalledWith('Dashboard');
    expect(screen.getByLabelText(TITLE).props.value).toBe('');

    // React Navigation applies setParams: the route comes back without prefill.
    await view.rerender(<IncidentCreateScreen {...props(undefined)} />);
    expect(screen.getByLabelText(TITLE).props.value).toBe('');
    expect(screen.queryByText('Découpe A')).toBeNull();
    expect(screen.getByText('Aucun équipement')).toBeTruthy();
  });

  it('prefills again on each opening from an equipment sheet, even the same one', async () => {
    const view = await render(
      <IncidentCreateScreen
        {...props({ equipmentId: 'equip-a', module: 'lighting', openedAt: 1 })}
      />,
    );
    await screen.findByText('Découpe A');

    // The user switches to another equipment, then leaves the tab without submitting.
    await fireEvent.press(screen.getByLabelText(FIELD));
    await fireEvent.press(await screen.findByLabelText('PAR B'));
    expect(screen.getByText('PAR B')).toBeTruthy();

    // Back on equipment A's sheet, "Signaler incident" again.
    await view.rerender(
      <IncidentCreateScreen
        {...props({ equipmentId: 'equip-a', module: 'lighting', openedAt: 2 })}
      />,
    );

    expect(await screen.findByText('Découpe A')).toBeTruthy();
    expect(screen.queryByText('PAR B')).toBeNull();
  });

  it('keeps the draft and shows the error when the submit fails', async () => {
    mockCreate.mockRejectedValue(new Error('Équipement introuvable'));
    await render(<IncidentCreateScreen {...props(undefined)} />);

    await fireEvent.changeText(screen.getByLabelText(TITLE), 'Câble DMX coupé');
    await fireEvent.press(screen.getByLabelText("Enregistrer l'incident"));

    expect(await screen.findByText('Équipement introuvable')).toBeTruthy();
    expect(screen.getByLabelText(TITLE).props.value).toBe('Câble DMX coupé');
    expect(navigation.setParams).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});
