// Values and field names mirror the backend models (docs/SCHEMA.md, target model).
// Timestamps are epoch ms; calendar days (no time of day) are 'YYYY-MM-DD' strings.

// ─────────────────────────────────────────────
// Modules
// ─────────────────────────────────────────────
export const MODULES = ['lighting', 'audio', 'stage'] as const;
export type Module = (typeof MODULES)[number];

// ─────────────────────────────────────────────
// Equipment
// ─────────────────────────────────────────────
export const EQUIPMENT_KINDS = {
  lighting: ['moving-head', 'fixed', 'laser', 'other'],
  audio: ['microphone', 'wireless', 'console', 'speaker', 'other'],
  stage: ['set', 'safety', 'rigging', 'other'],
} as const satisfies Record<Module, readonly string[]>;
export type EquipmentKind = (typeof EQUIPMENT_KINDS)[Module][number];

export type EquipmentStatus = 'ok' | 'to-check' | 'hs' | 'repair';

export interface Equipment {
  id: string;
  project_id: string;
  module: Module;
  name: string;
  kind: EquipmentKind;
  qr_code: string | null;
  status: EquipmentStatus;
  location: string | null;
  zone: string | null;
  responsible_person: string | null;
  last_check: number | null;
  available_from: string | null;
  available_to: string | null;
  dmx_universe: number | null;
  dmx_address: number | null;
  dmx_channels: number | null;
  notes: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

// ─────────────────────────────────────────────
// Incidents
// ─────────────────────────────────────────────
export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'in-progress' | 'resolved' | 'closed';

export interface Incident {
  id: string;
  project_id: string;
  module: Module;
  title: string;
  description: string | null;
  severity: IncidentSeverity;
  status: IncidentStatus;
  equipment_id: string | null;
  date: string;
  reported_by: string | null;
  resolved_at: number | null;
  resolution_notes: string | null;
  images: string[];
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

// ─────────────────────────────────────────────
// Outbox
// ─────────────────────────────────────────────
export type OutboxEventType =
  | 'EQUIPMENT_UPDATE_STATUS'
  | 'EQUIPMENT_UPDATE'
  | 'INCIDENT_CREATE'
  | 'INCIDENT_UPDATE';

export type OutboxStatus = 'PENDING' | 'SENT' | 'FAILED';

export interface OutboxEvent {
  event_id: string;
  device_id: string;
  type: OutboxEventType;
  payload_json: string;
  created_at: number;
  status: OutboxStatus;
  last_error: string | null;
  attempt_count: number;
}

// ─────────────────────────────────────────────
// Sync state
// ─────────────────────────────────────────────
export interface SyncState {
  key: string;
  value: string;
  updated_at: number;
}

// ─────────────────────────────────────────────
// Sync API contracts
// ─────────────────────────────────────────────
export interface SyncPushEvent {
  event_id: string;
  type: OutboxEventType;
  created_at: number;
  payload: Record<string, unknown>;
}

export interface SyncPushRequest {
  device_id: string;
  events: SyncPushEvent[];
}

export interface SyncPushAck {
  event_id: string;
  ok: boolean;
  error?: string;
}

export interface SyncPushResponse {
  acks: SyncPushAck[];
}

export type SyncChangeEntity = 'equipment' | 'incidents';
export type SyncChangeOp = 'upsert' | 'delete';

export interface SyncChange {
  entity: SyncChangeEntity;
  op: SyncChangeOp;
  data: Record<string, unknown>;
  updated_at: number;
}

export interface SyncPullResponse {
  next_cursor: string;
  changes: SyncChange[];
}

// ─────────────────────────────────────────────
// Auth API contracts (backend /api/auth)
// ─────────────────────────────────────────────

/** Returned by /api/auth/login and /api/auth/refresh. Only the fields the app uses. */
export interface TokenPair {
  /** Short-lived (15 min) token sent in the Authorization header. Kept in memory only. */
  access_token: string;
  /** Long-lived (30 days), single-use token exchanged for a new pair. Kept in secure storage. */
  refresh_token: string;
}

/**
 * Returned by /api/auth/offline-grants: an authorization signed by the server (Ed25519 JWT),
 * valid 7 days at most, that the phone checks alone to open without network.
 */
export interface OfflineGrantResponse {
  token: string;
  /** Device registered by the server for this authorization ("device::<uuid>"). */
  device_id: string;
}

/** Public key from /.well-known/jwks.json that verifies offline authorizations. */
export interface OfflineSigningKey {
  /** Key identifier, repeated in the header of each authorization. */
  kid: string;
  /** Ed25519 public key, base64url. */
  x: string;
}
