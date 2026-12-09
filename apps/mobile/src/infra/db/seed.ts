import { getAll, transaction } from './db';
import { log } from '@infra/logging/log';
import { DEMO_PROJECT_ID } from '@shared/constants';
import { toLocalDay } from '@shared/time';
import type { Equipment, Incident } from '@shared/types';

const TAG = 'Seed';

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

/** epoch ms offset from now */
const ago = (ms: number) => Date.now() - ms;
const h = (n: number) => n * 60 * 60 * 1000;
const d = (n: number) => n * 24 * h(1);

// ─────────────────────────────────────────────
// Demo data
// ─────────────────────────────────────────────

function equipment(
  fields: Pick<Equipment, 'id' | 'module' | 'name' | 'kind' | 'status'> & Partial<Equipment>,
): Equipment {
  const updatedAt = fields.updated_at ?? ago(d(1));
  return {
    project_id: DEMO_PROJECT_ID,
    qr_code: null,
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
    created_at: updatedAt,
    updated_at: updatedAt,
    deleted_at: null,
    ...fields,
  };
}

function incident(
  fields: Pick<
    Incident,
    'id' | 'module' | 'title' | 'severity' | 'status' | 'equipment_id' | 'created_at'
  > &
    Partial<Incident>,
): Incident {
  return {
    project_id: DEMO_PROJECT_ID,
    description: null,
    date: toLocalDay(fields.created_at),
    reported_by: null,
    resolved_at: null,
    resolution_notes: null,
    images: [],
    updated_at: fields.created_at,
    deleted_at: null,
    ...fields,
  };
}

const EQUIPMENT: Equipment[] = [
  equipment({
    id: 'equip-001',
    module: 'audio',
    name: 'Console Son DiGiCo SD12',
    kind: 'console',
    status: 'ok',
    qr_code: 'QR-SOUND-001',
    location: 'Régie Son',
    responsible_person: 'Martin Dupont',
    last_check: ago(d(2)),
    updated_at: ago(d(2)),
  }),
  equipment({
    id: 'equip-002',
    module: 'audio',
    name: 'Enceinte L-Acoustics K2 L',
    kind: 'speaker',
    status: 'ok',
    qr_code: 'QR-SOUND-002',
    location: 'Fond de scène',
    responsible_person: 'Martin Dupont',
    last_check: ago(d(1)),
    notes: 'Vérifier câblage XLR',
    updated_at: ago(d(1)),
  }),
  equipment({
    id: 'equip-003',
    module: 'lighting',
    name: 'Console Lumière GrandMA3',
    kind: 'other',
    status: 'to-check',
    qr_code: 'QR-LIGHT-001',
    location: 'Régie Lumière',
    responsible_person: 'Sophie Lemaire',
    last_check: ago(d(5)),
    notes: 'Patch DMX à reconfigurer',
    updated_at: ago(d(5)),
  }),
  equipment({
    id: 'equip-004',
    module: 'lighting',
    name: 'Lyre Robe BMFL Spot',
    kind: 'moving-head',
    status: 'hs',
    qr_code: 'QR-LIGHT-002',
    location: 'Gril',
    zone: 'Perche 3',
    responsible_person: 'Sophie Lemaire',
    last_check: ago(d(3)),
    dmx_universe: 1,
    dmx_address: 1,
    dmx_channels: 34,
    notes: 'Moteur pan bloqué — en attente pièce',
    updated_at: ago(h(6)),
  }),
  equipment({
    id: 'equip-005',
    module: 'lighting',
    name: 'Découpe ETC Source Four',
    kind: 'fixed',
    status: 'ok',
    qr_code: 'QR-LIGHT-003',
    location: 'Face',
    responsible_person: 'Léa Bernard',
    last_check: ago(d(1)),
    dmx_universe: 1,
    dmx_address: 101,
    dmx_channels: 1,
    updated_at: ago(d(1)),
  }),
  equipment({
    id: 'equip-006',
    module: 'stage',
    name: 'Praticable 2m×1m H60',
    kind: 'set',
    status: 'repair',
    qr_code: 'QR-PLAT-001',
    location: 'Zone scène principale',
    last_check: ago(d(7)),
    notes: 'Verrou de sécurité cassé — ne pas utiliser',
    updated_at: ago(h(12)),
  }),
  equipment({
    id: 'equip-007',
    module: 'stage',
    name: 'Harnais sécurité SALA DeltaPlus',
    kind: 'safety',
    status: 'ok',
    qr_code: 'QR-SECU-001',
    location: 'Local technique',
    responsible_person: 'Paul Moreau',
    last_check: ago(d(14)),
    notes: 'Prochain contrôle dans 6 mois',
    updated_at: ago(d(14)),
  }),
  equipment({
    id: 'equip-008',
    module: 'stage',
    name: 'Moteur chaîne Verlinde D8+ 500kg',
    kind: 'rigging',
    status: 'to-check',
    qr_code: 'QR-ACCROCHE-001',
    location: 'Gril',
    responsible_person: 'Paul Moreau',
    last_check: ago(d(30)),
    notes: 'Révision annuelle dépassée',
    updated_at: ago(d(30)),
  }),
];

const INCIDENTS: Incident[] = [
  incident({
    id: 'inc-001',
    module: 'lighting',
    equipment_id: 'equip-004',
    title: 'Lyre BMFL — moteur pan bloqué',
    severity: 'high',
    status: 'in-progress',
    description:
      'La lyre Robe BMFL Spot (gril, position 3) ne répond plus sur le pan. ' +
      'Le moteur semble mécaniquement bloqué. Maintien en sécurité, hors patch.',
    reported_by: 'Sophie Lemaire',
    created_at: ago(h(6)),
    updated_at: ago(h(5)),
  }),
  incident({
    id: 'inc-002',
    module: 'stage',
    equipment_id: 'equip-006',
    title: 'Praticable — verrou de sécurité cassé',
    severity: 'critical',
    status: 'open',
    description:
      'Le verrou de liaison du praticable 2m×1m H60 est cassé. ' +
      'Risque de désolidarisation en charge. Zone condamnée.',
    reported_by: 'Paul Moreau',
    created_at: ago(h(12)),
  }),
  incident({
    id: 'inc-003',
    module: 'lighting',
    equipment_id: 'equip-003',
    title: 'Console GrandMA3 — patch DMX perdu',
    severity: 'medium',
    status: 'open',
    description:
      'Après coupure secteur, le patch DMX de la console a été réinitialisé. ' +
      'Récupération du fichier de show en cours.',
    reported_by: 'Sophie Lemaire',
    created_at: ago(d(5)),
  }),
];

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

/**
 * Inserts demo data only if the equipment table is empty.
 * Safe to call at every startup (idempotent).
 */
export async function seedIfEmpty(): Promise<void> {
  const rows = await getAll<{ id: string }>('SELECT id FROM equipment LIMIT 1');
  if (rows.length > 0) {
    log.debug(TAG, 'DB already seeded — skipping');
    return;
  }

  log.info(TAG, 'Seeding demo data');

  await transaction(async txn => {
    for (const eq of EQUIPMENT) {
      await txn.runAsync(
        `INSERT INTO equipment
           (id, project_id, module, name, kind, qr_code, status, location, zone,
            responsible_person, last_check, available_from, available_to,
            dmx_universe, dmx_address, dmx_channels, notes, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          eq.id,
          eq.project_id,
          eq.module,
          eq.name,
          eq.kind,
          eq.qr_code,
          eq.status,
          eq.location,
          eq.zone,
          eq.responsible_person,
          eq.last_check,
          eq.available_from,
          eq.available_to,
          eq.dmx_universe,
          eq.dmx_address,
          eq.dmx_channels,
          eq.notes,
          eq.created_at,
          eq.updated_at,
          eq.deleted_at,
        ],
      );
    }

    for (const inc of INCIDENTS) {
      await txn.runAsync(
        `INSERT INTO incidents
           (id, project_id, module, title, description, severity, status, equipment_id, date,
            reported_by, resolved_at, resolution_notes, images, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          inc.id,
          inc.project_id,
          inc.module,
          inc.title,
          inc.description,
          inc.severity,
          inc.status,
          inc.equipment_id,
          inc.date,
          inc.reported_by,
          inc.resolved_at,
          inc.resolution_notes,
          JSON.stringify(inc.images),
          inc.created_at,
          inc.updated_at,
          inc.deleted_at,
        ],
      );
    }
  });

  log.info(TAG, `Seeded ${EQUIPMENT.length} equipment + ${INCIDENTS.length} incidents`);
}

/**
 * DEV ONLY — wipes all rows from every table.
 * Does NOT drop tables or reset schema_version.
 */
export async function resetDb(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    log.warn(TAG, 'resetDb() called in production — ignored');
    return;
  }
  log.warn(TAG, 'Resetting all data');
  await transaction(async txn => {
    await txn.execAsync('DELETE FROM outbox_events; DELETE FROM incidents; DELETE FROM equipment;');
  });
  log.warn(TAG, 'All data cleared');
}
