import { describe, expect, it } from '@jest/globals';

import {
  convertLegacyEquipment,
  convertLegacyIncident,
  type LegacyEquipmentRow,
  type LegacyIncidentRow,
} from './legacyV1';
import type { Module } from '@shared/types';

const PROJECT_ID = 'project-1';

function legacyEquipment(overrides: Partial<LegacyEquipmentRow> = {}): LegacyEquipmentRow {
  return {
    id: 'equip-1',
    name: 'Lyre',
    category: 'LUMIERE',
    qr_code: 'QR-1',
    location: 'Gril',
    status: 'OK',
    responsible_name: 'Sophie',
    last_check_at: 1_000,
    notes: 'RAS',
    updated_at: 2_000,
    deleted_at: null,
    ...overrides,
  };
}

function legacyIncident(overrides: Partial<LegacyIncidentRow> = {}): LegacyIncidentRow {
  return {
    id: 'inc-1',
    equipment_id: 'equip-1',
    title: 'Panne',
    severity: 'MOYENNE',
    status: 'OPEN',
    description: null,
    created_by: 'device-1',
    created_at: new Date(2026, 0, 5, 23, 30).getTime(),
    updated_at: new Date(2026, 0, 6, 8, 0).getTime(),
    deleted_at: null,
    ...overrides,
  };
}

describe('convertLegacyEquipment', () => {
  it.each([
    ['SON', 'audio', 'other'],
    ['LUMIERE', 'lighting', 'other'],
    ['VIDEO', 'stage', 'other'],
    ['PLATEAU', 'stage', 'other'],
    ['SECURITE', 'stage', 'safety'],
    ['ACCROCHE', 'stage', 'rigging'],
  ])('converts category %s to module %s and kind %s', (category, module, kind) => {
    const equipment = convertLegacyEquipment(legacyEquipment({ category }), PROJECT_ID);
    expect(equipment.module).toBe(module);
    expect(equipment.kind).toBe(kind);
  });

  it.each([
    ['OK', 'ok'],
    ['A_VERIFIER', 'to-check'],
    ['HS', 'hs'],
    ['EN_REPARATION', 'repair'],
  ])('converts status %s to %s', (status, expected) => {
    expect(convertLegacyEquipment(legacyEquipment({ status }), PROJECT_ID).status).toBe(expected);
  });

  it('renames fields, attaches the project and leaves the new fields empty', () => {
    const equipment = convertLegacyEquipment(legacyEquipment(), PROJECT_ID);
    expect(equipment).toMatchObject({
      project_id: PROJECT_ID,
      responsible_person: 'Sophie',
      last_check: 1_000,
      created_at: 2_000,
      updated_at: 2_000,
      zone: null,
      available_from: null,
      dmx_address: null,
    });
  });

  it('rejects an unknown category', () => {
    expect(() =>
      convertLegacyEquipment(legacyEquipment({ category: 'MAGIE' }), PROJECT_ID),
    ).toThrow('Unknown V1 value for equipment.category: "MAGIE"');
  });

  it('rejects an unknown status', () => {
    expect(() => convertLegacyEquipment(legacyEquipment({ status: 'CASSE' }), PROJECT_ID)).toThrow(
      'Unknown V1 value for equipment.status: "CASSE"',
    );
  });
});

describe('convertLegacyIncident', () => {
  const modules: ReadonlyMap<string, Module> = new Map([['equip-1', 'audio']]);

  it.each([
    ['FAIBLE', 'low'],
    ['MOYENNE', 'medium'],
    ['ELEVEE', 'high'],
  ])('converts severity %s to %s', (severity, expected) => {
    expect(convertLegacyIncident(legacyIncident({ severity }), modules, PROJECT_ID).severity).toBe(
      expected,
    );
  });

  it.each([
    ['OPEN', 'open'],
    ['IN_PROGRESS', 'in-progress'],
    ['RESOLVED', 'resolved'],
  ])('converts status %s to %s', (status, expected) => {
    expect(convertLegacyIncident(legacyIncident({ status }), modules, PROJECT_ID).status).toBe(
      expected,
    );
  });

  it('takes the module of the linked equipment', () => {
    expect(convertLegacyIncident(legacyIncident(), modules, PROJECT_ID).module).toBe('audio');
  });

  it('falls back to the stage module without a known linked equipment', () => {
    const withoutEquipment = legacyIncident({ equipment_id: null });
    const unknownEquipment = legacyIncident({ equipment_id: 'equip-404' });
    expect(convertLegacyIncident(withoutEquipment, modules, PROJECT_ID).module).toBe('stage');
    expect(convertLegacyIncident(unknownEquipment, modules, PROJECT_ID).module).toBe('stage');
  });

  it('renames the author, dates the incident on its creation day and attaches the project', () => {
    const incident = convertLegacyIncident(legacyIncident(), modules, PROJECT_ID);
    expect(incident).toMatchObject({
      project_id: PROJECT_ID,
      reported_by: 'device-1',
      date: '2026-01-05',
      images: [],
      resolved_at: null,
    });
  });

  it('rejects an unknown severity', () => {
    expect(() =>
      convertLegacyIncident(legacyIncident({ severity: 'EXTREME' }), modules, PROJECT_ID),
    ).toThrow('Unknown V1 value for incident.severity: "EXTREME"');
  });
});
