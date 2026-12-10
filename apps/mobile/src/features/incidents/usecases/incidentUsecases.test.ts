import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { getAllEquipment, getEquipmentById } from '@infra/db/repos/equipmentRepo';
import { insertIncident } from '@infra/db/repos/incidentRepo';
import { enqueue } from '@infra/db/repos/outboxRepo';
import type { Equipment } from '@shared/types';
import {
  createIncident,
  EQUIPMENT_NOT_FOUND_MESSAGE,
  listEquipmentOptions,
  type CreateIncidentInput,
} from './incidentUsecases';

jest.mock('@infra/db/repos/equipmentRepo', () => ({
  getAllEquipment: jest.fn(),
  getEquipmentById: jest.fn(),
}));
jest.mock('@infra/db/repos/incidentRepo', () => ({ insertIncident: jest.fn() }));
jest.mock('@infra/db/repos/outboxRepo', () => ({ enqueue: jest.fn() }));
jest.mock('@infra/sync/device', () => ({ getDeviceId: jest.fn(async () => 'device-1') }));
jest.mock('@infra/sync/syncEngine', () => ({ maybeSync: jest.fn(async () => undefined) }));
jest.mock('@shared/ids', () => ({ uuid: jest.fn(() => 'uuid-1') }));

const mockGetAllEquipment = jest.mocked(getAllEquipment);
const mockGetEquipmentById = jest.mocked(getEquipmentById);
const mockInsertIncident = jest.mocked(insertIncident);
const mockEnqueue = jest.mocked(enqueue);

function equipment(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: 'equip-1',
    project_id: 'project-1',
    module: 'lighting',
    name: 'Lyre face jardin',
    kind: 'moving-head',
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
    ...overrides,
  };
}

const baseInput: CreateIncidentInput = {
  title: 'Lyre muette',
  module: 'lighting',
  severity: 'high',
  description: '',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockInsertIncident.mockResolvedValue(undefined);
  mockEnqueue.mockResolvedValue(undefined);
});

describe('listEquipmentOptions', () => {
  it('returns the local equipment list', async () => {
    const list = [equipment(), equipment({ id: 'equip-2', name: 'Console' })];
    mockGetAllEquipment.mockResolvedValue(list);

    await expect(listEquipmentOptions()).resolves.toEqual(list);
  });
});

describe('createIncident', () => {
  it('attaches an existing equipment and enqueues the outbox event', async () => {
    mockGetEquipmentById.mockResolvedValue(equipment());

    const incident = await createIncident({ ...baseInput, equipment_id: 'equip-1' });

    expect(mockGetEquipmentById).toHaveBeenCalledWith('equip-1');
    expect(incident.equipment_id).toBe('equip-1');
    expect(mockInsertIncident).toHaveBeenCalledWith(
      expect.objectContaining({ equipment_id: 'equip-1', title: 'Lyre muette' }),
    );
    expect(mockEnqueue).toHaveBeenCalledTimes(1);
    const event = mockEnqueue.mock.calls[0][0];
    expect(event.type).toBe('INCIDENT_CREATE');
    expect(JSON.parse(event.payload_json)).toMatchObject({ equipment_id: 'equip-1' });
  });

  it('creates an incident without equipment', async () => {
    const incident = await createIncident(baseInput);

    expect(mockGetEquipmentById).not.toHaveBeenCalled();
    expect(incident.equipment_id).toBeNull();
    expect(mockInsertIncident).toHaveBeenCalledWith(
      expect.objectContaining({ equipment_id: null }),
    );
  });

  it('rejects an unknown equipment without writing anything', async () => {
    mockGetEquipmentById.mockResolvedValue(null);

    await expect(createIncident({ ...baseInput, equipment_id: 'ghost' })).rejects.toThrow(
      EQUIPMENT_NOT_FOUND_MESSAGE,
    );
    expect(mockInsertIncident).not.toHaveBeenCalled();
    expect(mockEnqueue).not.toHaveBeenCalled();
  });

  it('rejects a soft-deleted equipment', async () => {
    mockGetEquipmentById.mockResolvedValue(equipment({ deleted_at: 1000 }));

    await expect(createIncident({ ...baseInput, equipment_id: 'equip-1' })).rejects.toThrow(
      EQUIPMENT_NOT_FOUND_MESSAGE,
    );
    expect(mockInsertIncident).not.toHaveBeenCalled();
  });
});
