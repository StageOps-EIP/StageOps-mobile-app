import { getDatabase } from './db';
import {
  CREATE_EQUIPMENT_V4,
  CREATE_INCIDENTS_V4,
  CREATE_INDEXES_V4,
  MIGRATION_V1,
  REPLACE_V1_TABLES,
  SCHEMA_VERSION,
} from './schema';
import {
  convertLegacyEquipment,
  convertLegacyIncident,
  type LegacyEquipmentRow,
  type LegacyIncidentRow,
} from './legacyV1';
import { log } from '@infra/logging/log';
import { DEMO_PROJECT_ID } from '@shared/constants';

const TAG = 'Migrations';
const VERSION_KEY = 'schema_version';

// ─────────────────────────────────────────────
// Version helpers (stored in sync_state)
// ─────────────────────────────────────────────

async function getStoredVersion(): Promise<number> {
  const db = getDatabase();
  try {
    // sync_state might not exist yet on first run
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM sync_state WHERE key = ?`,
      [VERSION_KEY],
    );
    return row ? parseInt(row.value, 10) : 0;
  } catch {
    // Table doesn't exist yet — version is 0
    return 0;
  }
}

async function setStoredVersion(version: number, db = getDatabase()): Promise<void> {
  await db.runAsync(
    `INSERT INTO sync_state (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [VERSION_KEY, String(version), Date.now()],
  );
}

// ─────────────────────────────────────────────
// Individual version runners
// ─────────────────────────────────────────────

async function applyMigrationV1(): Promise<void> {
  const db = getDatabase();
  log.info(TAG, 'Applying migration V1 — initial schema');
  // execAsync supports multiple statements separated by semicolons
  await db.withExclusiveTransactionAsync(async txn => {
    for (const stmt of MIGRATION_V1) {
      await txn.execAsync(stmt);
    }
  });
  await setStoredVersion(1);
  log.info(TAG, 'Migration V1 applied');
}

async function applyMigrationV4(): Promise<void> {
  const db = getDatabase();
  log.info(TAG, 'Applying migration V4 — equipment and incidents aligned on the backend');
  await db.withExclusiveTransactionAsync(async txn => {
    // Convert everything before touching the schema: an unknown V1 value throws here
    // and the transaction leaves the V1 tables untouched.
    const legacyEquipment = await txn.getAllAsync<LegacyEquipmentRow>('SELECT * FROM equipment');
    const legacyIncidents = await txn.getAllAsync<LegacyIncidentRow>('SELECT * FROM incidents');
    const equipment = legacyEquipment.map(row => convertLegacyEquipment(row, DEMO_PROJECT_ID));
    const modules = new Map(equipment.map(eq => [eq.id, eq.module]));
    const incidents = legacyIncidents.map(row =>
      convertLegacyIncident(row, modules, DEMO_PROJECT_ID),
    );

    await txn.execAsync(CREATE_EQUIPMENT_V4);
    await txn.execAsync(CREATE_INCIDENTS_V4);

    for (const eq of equipment) {
      await txn.runAsync(
        `INSERT INTO equipment_v4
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

    for (const inc of incidents) {
      await txn.runAsync(
        `INSERT INTO incidents_v4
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

    await txn.execAsync(REPLACE_V1_TABLES);
    await txn.execAsync(CREATE_INDEXES_V4);
    // Inside the transaction: V4 must never run twice on already converted tables.
    await setStoredVersion(4, txn);
  });
  log.info(TAG, 'Migration V4 applied');
}

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

/**
 * Run all pending migrations against the open database.
 *
 * - Idempotent: safe to call every time at startup.
 * - Reads current schema version from `sync_state.schema_version`.
 * - Applies each version in order up to `SCHEMA_VERSION`.
 *
 * @example
 * // In AppProviders.tsx:
 * await openDatabase();
 * await migrate();
 */
export async function migrate(): Promise<void> {
  log.info(TAG, 'Checking schema version');

  const current = await getStoredVersion();
  log.info(TAG, `Schema: current=${current}, target=${SCHEMA_VERSION}`);

  if (current > SCHEMA_VERSION) {
    log.warn(TAG, `Stored schema V${current} is newer than this app (V${SCHEMA_VERSION})`);
    return;
  }
  if (current === SCHEMA_VERSION) {
    log.info(TAG, 'Schema is up to date');
    return;
  }

  // Apply each pending version in sequence (V2 and V3 are reserved, see schema.ts)
  if (current < 1) await applyMigrationV1();
  if (current < 4) await applyMigrationV4();

  log.info(TAG, `Migration complete. Schema is now V${SCHEMA_VERSION}`);
}
