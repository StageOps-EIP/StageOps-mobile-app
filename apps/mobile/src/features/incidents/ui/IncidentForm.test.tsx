import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Keyboard } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Equipment } from '@shared/types';
import { listEquipmentOptions } from '../usecases/incidentUsecases';
import { LOAD_ERROR_MESSAGE } from './EquipmentPicker';
import { IncidentForm } from './IncidentForm';

// expo-font (pulled by vector-icons) needs native assets: render icons as nothing.
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../usecases/incidentUsecases', () => ({ listEquipmentOptions: jest.fn() }));
jest.mock('@infra/logging/log', () => ({
  log: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// Without Babel's transform cache (CI), the first render transforms the React Native
// modules it loads (Modal, FlatList, KeyboardAvoidingView…): about 7 s, above Jest's 5 s.
jest.setTimeout(30_000);

const mockList = jest.mocked(listEquipmentOptions);

function equipment(id: string, name: string, module: Equipment['module']): Equipment {
  return {
    id,
    project_id: 'project-1',
    module,
    name,
    kind: 'other',
    qr_code: null,
    status: 'ok',
    location: 'Plateau',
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

const LYRE = equipment('equip-lyre', 'Lyre face jardin', 'lighting');
const CONSOLE = equipment('equip-console', 'Console son', 'audio');

async function renderForm(props: Partial<Parameters<typeof IncidentForm>[0]> = {}) {
  const onSubmit = jest.fn();
  await render(<IncidentForm submitting={false} error={null} onSubmit={onSubmit} {...props} />);
  return { onSubmit };
}

async function submitWithTitle(title: string) {
  await fireEvent.changeText(screen.getByLabelText("Titre de l'incident"), title);
  await fireEvent.press(screen.getByLabelText("Enregistrer l'incident"));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockList.mockResolvedValue([LYRE, CONSOLE]);
});

describe('IncidentForm — choix de l’équipement', () => {
  it('submits the equipment chosen in the list, with its module', async () => {
    const { onSubmit } = await renderForm();

    await fireEvent.press(await screen.findByLabelText("Choisir l'équipement concerné"));
    await fireEvent.press(await screen.findByLabelText('Console son'));
    expect(screen.getByText('Console son')).toBeTruthy();

    await submitWithTitle('Larsen');

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Larsen', equipment_id: 'equip-console', module: 'audio' }),
    );
  });

  it('shows and submits the prefilled equipment', async () => {
    const { onSubmit } = await renderForm({
      initialEquipmentId: 'equip-lyre',
      initialModule: 'lighting',
    });

    expect(await screen.findByText('Lyre face jardin')).toBeTruthy();
    await submitWithTitle('Lyre muette');

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ equipment_id: 'equip-lyre', module: 'lighting' }),
    );
  });

  it('lets the user remove the equipment', async () => {
    const { onSubmit } = await renderForm({ initialEquipmentId: 'equip-lyre' });

    await screen.findByText('Lyre face jardin');
    await fireEvent.press(screen.getByLabelText("Choisir l'équipement concerné"));
    await fireEvent.press(await screen.findByLabelText('Aucun équipement'));
    await submitWithTitle('Panne générale');

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ equipment_id: undefined }));
  });

  it('shows a visible error when the list fails to load, then retries', async () => {
    mockList.mockRejectedValueOnce(new Error('SQLITE_BUSY'));
    await renderForm();

    expect(await screen.findByText(LOAD_ERROR_MESSAGE)).toBeTruthy();

    // Opening the picker reloads the list (still failing here).
    mockList.mockRejectedValueOnce(new Error('SQLITE_BUSY'));
    await fireEvent.press(screen.getByLabelText("Choisir l'équipement concerné"));
    await fireEvent.press(await screen.findByLabelText('Réessayer de charger les équipements'));

    expect(await screen.findByLabelText('Lyre face jardin')).toBeTruthy();
    expect(screen.queryByText(LOAD_ERROR_MESSAGE)).toBeNull();
  });
  it('selects a result on the first tap with the keyboard open, then closes the keyboard', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const { onSubmit } = await renderForm();

    await fireEvent.press(await screen.findByLabelText("Choisir l'équipement concerné"));
    const search = screen.getByLabelText('Rechercher un équipement');
    await fireEvent(search, 'focus');
    await fireEvent.changeText(search, 'console');

    // "handled": a tap on a result is processed instead of only dismissing the keyboard.
    expect(screen.getByTestId('equipment-picker-list').props.keyboardShouldPersistTaps).toBe(
      'handled',
    );
    expect(screen.queryByLabelText('Lyre face jardin')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Console son'));

    expect(dismiss).toHaveBeenCalled();
    expect(screen.queryByLabelText('Rechercher un équipement')).toBeNull();
    expect(screen.getByText('Console son')).toBeTruthy();

    await submitWithTitle('Larsen');
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ equipment_id: 'equip-console' }),
    );
    dismiss.mockRestore();
  });
});
