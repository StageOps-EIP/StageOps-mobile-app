import { run, getAll, getFirst } from '@infra/db/db';
import type { Equipment, EquipmentStatus, Module } from '@shared/types';

// ─────────────────────────────────────────────
// Filter type
// ─────────────────────────────────────────────

export interface EquipmentFilter {
  search?: string;
  status?: EquipmentStatus | null;
  module?: Module | null;
}

// ─────────────────────────────────────────────
// Reads
// ─────────────────────────────────────────────

/** Returns all equipment rows that haven't been soft-deleted. */
export async function getAllEquipment(): Promise<Equipment[]> {
  return getAll<Equipment>(`SELECT * FROM equipment WHERE deleted_at IS NULL ORDER BY name ASC`);
}

/**
 * Returns equipment filtered by optional search text, status and module.
 * All filtering is done in SQL for efficiency.
 */
export async function listEquipment(filter: EquipmentFilter = {}): Promise<Equipment[]> {
  const conditions: string[] = ['deleted_at IS NULL'];
  const params: (string | number)[] = [];

  if (filter.status) {
    conditions.push('status = ?');
    params.push(filter.status);
  }
  if (filter.module) {
    conditions.push('module = ?');
    params.push(filter.module);
  }
  if (filter.search && filter.search.trim().length > 0) {
    conditions.push('(name LIKE ? OR location LIKE ? OR zone LIKE ? OR responsible_person LIKE ?)');
    const term = `%${filter.search.trim()}%`;
    params.push(term, term, term, term);
  }

  return getAll<Equipment>(
    `SELECT * FROM equipment WHERE ${conditions.join(' AND ')} ORDER BY name ASC`,
    params,
  );
}

/** Returns a single equipment row or null. */
export async function getEquipmentById(id: string): Promise<Equipment | null> {
  return getFirst<Equipment>(`SELECT * FROM equipment WHERE id = ?`, [id]);
}

// ─────────────────────────────────────────────
// Writes
// ─────────────────────────────────────────────

/**
 * Insert or replace an equipment row.
 * Used by both local edits and incoming sync deltas.
 * Conflict is resolved by "last write wins" on `updated_at`.
 */
export async function upsertEquipment(eq: Equipment): Promise<void> {
  await run(
    `INSERT INTO equipment
       (id, project_id, module, name, kind, qr_code, status, location, zone,
        responsible_person, last_check, available_from, available_to,
        dmx_universe, dmx_address, dmx_channels, notes, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       project_id         = excluded.project_id,
       module             = excluded.module,
       name               = excluded.name,
       kind               = excluded.kind,
       qr_code            = excluded.qr_code,
       status             = excluded.status,
       location           = excluded.location,
       zone               = excluded.zone,
       responsible_person = excluded.responsible_person,
       last_check         = excluded.last_check,
       available_from     = excluded.available_from,
       available_to       = excluded.available_to,
       dmx_universe       = excluded.dmx_universe,
       dmx_address        = excluded.dmx_address,
       dmx_channels       = excluded.dmx_channels,
       notes              = excluded.notes,
       updated_at         = excluded.updated_at,
       deleted_at         = excluded.deleted_at
     WHERE excluded.updated_at >= equipment.updated_at`,
    [
      eq.id,
      eq.project_id,
      eq.module,
      eq.name,
      eq.kind,
      eq.qr_code ?? null,
      eq.status,
      eq.location ?? null,
      eq.zone ?? null,
      eq.responsible_person ?? null,
      eq.last_check ?? null,
      eq.available_from ?? null,
      eq.available_to ?? null,
      eq.dmx_universe ?? null,
      eq.dmx_address ?? null,
      eq.dmx_channels ?? null,
      eq.notes ?? null,
      eq.created_at,
      eq.updated_at,
      eq.deleted_at ?? null,
    ],
  );
}

/**
 * Soft-delete: sets deleted_at to the given timestamp.
 * Does not remove the row so that outbox events can still reference it.
 */
export async function softDeleteEquipment(id: string, deletedAt: number): Promise<void> {
  await run(`UPDATE equipment SET deleted_at = ?, updated_at = ? WHERE id = ?`, [
    deletedAt,
    deletedAt,
    id,
  ]);
}
