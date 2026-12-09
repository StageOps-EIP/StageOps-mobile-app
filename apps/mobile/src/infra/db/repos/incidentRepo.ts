import { run, getAll, getFirst } from '@infra/db/db';
import type { Incident } from '@shared/types';

/** `images` is stored as a JSON array in a TEXT column. */
type IncidentRow = Omit<Incident, 'images'> & { images: string };

function toIncident(row: IncidentRow): Incident {
  return { ...row, images: JSON.parse(row.images) as string[] };
}

function toParams(inc: Incident) {
  return [
    inc.id,
    inc.project_id,
    inc.module,
    inc.title,
    inc.description ?? null,
    inc.severity,
    inc.status,
    inc.equipment_id ?? null,
    inc.date,
    inc.reported_by ?? null,
    inc.resolved_at ?? null,
    inc.resolution_notes ?? null,
    // Pulled data is not validated yet (validation.ts): never write a NULL list.
    JSON.stringify(inc.images ?? []),
    inc.created_at,
    inc.updated_at,
    inc.deleted_at ?? null,
  ];
}

const INSERT_COLUMNS = `
  (id, project_id, module, title, description, severity, status, equipment_id, date,
   reported_by, resolved_at, resolution_notes, images, created_at, updated_at, deleted_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

// ─────────────────────────────────────────────
// Reads
// ─────────────────────────────────────────────

/** Returns all non-deleted incidents, newest first. */
export async function getAllIncidents(): Promise<Incident[]> {
  const rows = await getAll<IncidentRow>(
    `SELECT * FROM incidents WHERE deleted_at IS NULL ORDER BY created_at DESC`,
  );
  return rows.map(toIncident);
}

/**
 * Returns the `limit` most recent incidents from the last 24 h.
 * Used by the dashboard to surface activity at a glance.
 */
export async function listRecentIncidents(limit: number): Promise<Incident[]> {
  const since = Date.now() - 24 * 60 * 60 * 1_000;
  const rows = await getAll<IncidentRow>(
    `SELECT * FROM incidents
      WHERE deleted_at IS NULL
        AND created_at >= ?
      ORDER BY created_at DESC
      LIMIT ?`,
    [since, limit],
  );
  return rows.map(toIncident);
}

/** Returns a single incident row or null. */
export async function getIncidentById(id: string): Promise<Incident | null> {
  const row = await getFirst<IncidentRow>(`SELECT * FROM incidents WHERE id = ?`, [id]);
  return row ? toIncident(row) : null;
}

// ─────────────────────────────────────────────
// Writes
// ─────────────────────────────────────────────

/**
 * Insert a brand new incident (local creation flow).
 * Fails loudly on duplicate id — use {@link upsertIncident} for sync deltas.
 */
export async function insertIncident(inc: Incident): Promise<void> {
  await run(`INSERT INTO incidents ${INSERT_COLUMNS}`, toParams(inc));
}

/**
 * Insert or replace an incident row.
 * Used by incoming sync deltas — "last write wins" on `updated_at`.
 */
export async function upsertIncident(inc: Incident): Promise<void> {
  await run(
    `INSERT INTO incidents ${INSERT_COLUMNS}
     ON CONFLICT(id) DO UPDATE SET
       project_id       = excluded.project_id,
       module           = excluded.module,
       title            = excluded.title,
       description      = excluded.description,
       severity         = excluded.severity,
       status           = excluded.status,
       equipment_id     = excluded.equipment_id,
       date             = excluded.date,
       reported_by      = excluded.reported_by,
       resolved_at      = excluded.resolved_at,
       resolution_notes = excluded.resolution_notes,
       images           = excluded.images,
       updated_at       = excluded.updated_at,
       deleted_at       = excluded.deleted_at
     WHERE excluded.updated_at >= incidents.updated_at`,
    toParams(inc),
  );
}

/**
 * Soft-delete: sets deleted_at to the given timestamp.
 */
export async function softDeleteIncident(id: string, deletedAt: number): Promise<void> {
  await run(`UPDATE incidents SET deleted_at = ?, updated_at = ? WHERE id = ?`, [
    deletedAt,
    deletedAt,
    id,
  ]);
}
