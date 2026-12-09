import { toLocalDay } from '@shared/time';
import type {
  Equipment,
  EquipmentKind,
  EquipmentStatus,
  Incident,
  IncidentSeverity,
  IncidentStatus,
  Module,
} from '@shared/types';

// Converts rows of the V1 schema (French values, `category`; unchanged by the reserved
// V2/V3) to the model aligned on the backend. Frozen with migration V4: never change a
// mapping once merged.

export interface LegacyEquipmentRow {
  id: string;
  name: string;
  category: string;
  qr_code: string;
  location: string;
  status: string;
  responsible_name: string | null;
  last_check_at: number | null;
  notes: string | null;
  updated_at: number;
  deleted_at: number | null;
}

export interface LegacyIncidentRow {
  id: string;
  equipment_id: string | null;
  title: string;
  severity: string;
  status: string;
  description: string | null;
  created_by: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

const CATEGORY_TO_MODULE_KIND: Record<string, { module: Module; kind: EquipmentKind }> = {
  SON: { module: 'audio', kind: 'other' },
  LUMIERE: { module: 'lighting', kind: 'other' },
  VIDEO: { module: 'stage', kind: 'other' },
  PLATEAU: { module: 'stage', kind: 'other' },
  SECURITE: { module: 'stage', kind: 'safety' },
  ACCROCHE: { module: 'stage', kind: 'rigging' },
};

const EQUIPMENT_STATUS: Record<string, EquipmentStatus> = {
  OK: 'ok',
  A_VERIFIER: 'to-check',
  HS: 'hs',
  EN_REPARATION: 'repair',
};

const INCIDENT_SEVERITY: Record<string, IncidentSeverity> = {
  FAIBLE: 'low',
  MOYENNE: 'medium',
  ELEVEE: 'high',
};

const INCIDENT_STATUS: Record<string, IncidentStatus> = {
  OPEN: 'open',
  IN_PROGRESS: 'in-progress',
  RESOLVED: 'resolved',
};

/** Module of a V1 incident that has no linked equipment. */
const INCIDENT_DEFAULT_MODULE: Module = 'stage';

function lookup<T>(table: Record<string, T>, field: string, value: string): T {
  const mapped = table[value];
  if (mapped === undefined) {
    throw new Error(`Unknown V1 value for ${field}: "${value}"`);
  }
  return mapped;
}

export function convertLegacyEquipment(row: LegacyEquipmentRow, projectId: string): Equipment {
  const { module, kind } = lookup(CATEGORY_TO_MODULE_KIND, 'equipment.category', row.category);
  return {
    id: row.id,
    project_id: projectId,
    module,
    name: row.name,
    kind,
    qr_code: row.qr_code,
    status: lookup(EQUIPMENT_STATUS, 'equipment.status', row.status),
    location: row.location,
    zone: null,
    responsible_person: row.responsible_name,
    last_check: row.last_check_at,
    available_from: null,
    available_to: null,
    dmx_universe: null,
    dmx_address: null,
    dmx_channels: null,
    notes: row.notes,
    created_at: row.updated_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

/** `equipmentModules` maps each equipment id to its (already converted) module. */
export function convertLegacyIncident(
  row: LegacyIncidentRow,
  equipmentModules: ReadonlyMap<string, Module>,
  projectId: string,
): Incident {
  const linkedModule = row.equipment_id ? equipmentModules.get(row.equipment_id) : undefined;
  return {
    id: row.id,
    project_id: projectId,
    module: linkedModule ?? INCIDENT_DEFAULT_MODULE,
    title: row.title,
    description: row.description,
    severity: lookup(INCIDENT_SEVERITY, 'incident.severity', row.severity),
    status: lookup(INCIDENT_STATUS, 'incident.status', row.status),
    equipment_id: row.equipment_id,
    date: toLocalDay(row.created_at),
    reported_by: row.created_by,
    resolved_at: null,
    resolution_notes: null,
    images: [],
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}
