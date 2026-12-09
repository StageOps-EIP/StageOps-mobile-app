import { describe, expect, it, jest } from '@jest/globals';

import { computeDashboardStats } from './dashboardUsecases';
import type { Equipment, EquipmentStatus, Incident, IncidentStatus } from '@shared/types';

jest.mock('@infra/db/repos/equipmentRepo', () => ({}));
jest.mock('@infra/db/repos/incidentRepo', () => ({}));

function equipment(status: EquipmentStatus): Equipment {
  return {
    id: `equip-${status}`,
    project_id: 'project-1',
    module: 'lighting',
    name: 'Lyre',
    kind: 'moving-head',
    qr_code: null,
    status,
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

function incident(status: IncidentStatus): Incident {
  return {
    id: `inc-${status}`,
    project_id: 'project-1',
    module: 'audio',
    title: 'Panne',
    description: null,
    severity: 'medium',
    status,
    equipment_id: null,
    date: '2026-01-05',
    reported_by: null,
    resolved_at: null,
    resolution_notes: null,
    images: [],
    created_at: 0,
    updated_at: 0,
    deleted_at: null,
  };
}

describe('computeDashboardStats', () => {
  it('counts equipment by status and active incidents', () => {
    const stats = computeDashboardStats(
      [
        equipment('ok'),
        equipment('ok'),
        equipment('to-check'),
        equipment('hs'),
        equipment('repair'),
      ],
      [incident('open'), incident('in-progress'), incident('resolved'), incident('closed')],
    );
    expect(stats).toEqual({ hs: 1, aVerifier: 1, operationnels: 2, openIncidents: 2 });
  });

  it('returns zero counts when there is no data', () => {
    expect(computeDashboardStats([], [])).toEqual({
      hs: 0,
      aVerifier: 0,
      operationnels: 0,
      openIncidents: 0,
    });
  });
});
