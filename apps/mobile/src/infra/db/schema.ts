/**
 * SQLite schema V0 — CREATE TABLE IF NOT EXISTS statements.
 *
 * Rules:
 * - Every statement is idempotent (IF NOT EXISTS).
 * - Timestamps are stored as INTEGER epoch ms.
 * - Soft-delete via deleted_at.
 */

export const SCHEMA_VERSION = 4;

// ─────────────────────────────────────────────
// Table definitions
// ─────────────────────────────────────────────

export const CREATE_EQUIPMENT = `
  CREATE TABLE IF NOT EXISTS equipment (
    id               TEXT    NOT NULL PRIMARY KEY,
    name             TEXT    NOT NULL,
    category         TEXT    NOT NULL,
    qr_code          TEXT    NOT NULL UNIQUE,
    location         TEXT    NOT NULL,
    status           TEXT    NOT NULL DEFAULT 'OK',
    responsible_name TEXT,
    last_check_at    INTEGER,
    notes            TEXT,
    updated_at       INTEGER NOT NULL,
    deleted_at       INTEGER
  );
`;

export const CREATE_INCIDENTS = `
  CREATE TABLE IF NOT EXISTS incidents (
    id           TEXT    NOT NULL PRIMARY KEY,
    equipment_id TEXT,
    title        TEXT    NOT NULL,
    severity     TEXT    NOT NULL DEFAULT 'FAIBLE',
    status       TEXT    NOT NULL DEFAULT 'OPEN',
    description  TEXT,
    created_by   TEXT,
    created_at   INTEGER NOT NULL,
    updated_at   INTEGER NOT NULL,
    deleted_at   INTEGER
  );
`;

export const CREATE_OUTBOX_EVENTS = `
  CREATE TABLE IF NOT EXISTS outbox_events (
    event_id      TEXT    NOT NULL PRIMARY KEY,
    device_id     TEXT    NOT NULL,
    type          TEXT    NOT NULL,
    payload_json  TEXT    NOT NULL,
    created_at    INTEGER NOT NULL,
    status        TEXT    NOT NULL DEFAULT 'PENDING',
    last_error    TEXT,
    attempt_count INTEGER NOT NULL DEFAULT 0
  );
`;

export const CREATE_SYNC_STATE = `
  CREATE TABLE IF NOT EXISTS sync_state (
    key        TEXT    NOT NULL PRIMARY KEY,
    value      TEXT    NOT NULL,
    updated_at INTEGER NOT NULL
  );
`;

// ─────────────────────────────────────────────
// Indexes (idempotent)
// ─────────────────────────────────────────────

export const CREATE_INDEXES = `
  CREATE INDEX IF NOT EXISTS idx_equipment_status    ON equipment (status);
  CREATE INDEX IF NOT EXISTS idx_equipment_category  ON equipment (category);
  CREATE INDEX IF NOT EXISTS idx_equipment_updated   ON equipment (updated_at);
  CREATE INDEX IF NOT EXISTS idx_incidents_status    ON incidents (status);
  CREATE INDEX IF NOT EXISTS idx_incidents_equipment ON incidents (equipment_id);
  CREATE INDEX IF NOT EXISTS idx_outbox_status       ON outbox_events (status, created_at);
`;

// ─────────────────────────────────────────────
// V0 migration bundle
// ─────────────────────────────────────────────

/** All DDL statements for schema V1, in execution order. */
export const MIGRATION_V1: string[] = [
  CREATE_EQUIPMENT,
  CREATE_INCIDENTS,
  CREATE_OUTBOX_EVENTS,
  CREATE_SYNC_STATE,
  CREATE_INDEXES,
];

// ─────────────────────────────────────────────
// V2, V3 — reserved, never reuse
// ─────────────────────────────────────────────

// Used by the 2D scene of the pre-reset `main` (branch backup/main-avant-reset): devices
// that ran it are at V3, with the same equipment/incidents tables as V1 plus an unused
// `scene_equipment` table.

// ─────────────────────────────────────────────
// V4 — equipment and incidents aligned on the backend model
// ─────────────────────────────────────────────

// Created under a temporary name, filled from the V1 tables, then renamed
// (see applyMigrationV4): SQLite cannot change columns or constraints in place.

export const CREATE_EQUIPMENT_V4 = `
  CREATE TABLE equipment_v4 (
    id                 TEXT    NOT NULL PRIMARY KEY,
    project_id         TEXT    NOT NULL,
    module             TEXT    NOT NULL,
    name               TEXT    NOT NULL,
    kind               TEXT    NOT NULL,
    qr_code            TEXT,
    status             TEXT    NOT NULL DEFAULT 'ok',
    location           TEXT,
    zone               TEXT,
    responsible_person TEXT,
    last_check         INTEGER,
    available_from     TEXT,
    available_to       TEXT,
    dmx_universe       INTEGER,
    dmx_address        INTEGER,
    dmx_channels       INTEGER,
    notes              TEXT,
    created_at         INTEGER NOT NULL,
    updated_at         INTEGER NOT NULL,
    deleted_at         INTEGER
  );
`;

export const CREATE_INCIDENTS_V4 = `
  CREATE TABLE incidents_v4 (
    id               TEXT    NOT NULL PRIMARY KEY,
    project_id       TEXT    NOT NULL,
    module           TEXT    NOT NULL,
    title            TEXT    NOT NULL,
    description      TEXT,
    severity         TEXT    NOT NULL DEFAULT 'low',
    status           TEXT    NOT NULL DEFAULT 'open',
    equipment_id     TEXT,
    date             TEXT    NOT NULL,
    reported_by      TEXT,
    resolved_at      INTEGER,
    resolution_notes TEXT,
    images           TEXT    NOT NULL DEFAULT '[]',
    created_at       INTEGER NOT NULL,
    updated_at       INTEGER NOT NULL,
    deleted_at       INTEGER
  );
`;

export const REPLACE_V1_TABLES = `
  DROP TABLE equipment;
  DROP TABLE incidents;
  ALTER TABLE equipment_v4 RENAME TO equipment;
  ALTER TABLE incidents_v4 RENAME TO incidents;
`;

export const CREATE_INDEXES_V4 = `
  CREATE INDEX IF NOT EXISTS idx_equipment_status    ON equipment (status);
  CREATE INDEX IF NOT EXISTS idx_equipment_module    ON equipment (module);
  CREATE INDEX IF NOT EXISTS idx_equipment_project   ON equipment (project_id);
  CREATE INDEX IF NOT EXISTS idx_equipment_updated   ON equipment (updated_at);
  CREATE INDEX IF NOT EXISTS idx_incidents_status    ON incidents (status);
  CREATE INDEX IF NOT EXISTS idx_incidents_equipment ON incidents (equipment_id);
  CREATE INDEX IF NOT EXISTS idx_incidents_project   ON incidents (project_id);
`;
