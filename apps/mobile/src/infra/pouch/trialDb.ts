import './polyfills';

import PouchDB from 'pouchdb-core';
import HttpPouch from 'pouchdb-adapter-http';
import replication from 'pouchdb-replication';
import genericSQLitePlugin, {
  GENERIC_SQLITE_ADAPTER,
  type GenericSQLitePouchOptions,
} from 'pouchdb-adapter-generic-sqlite';
import { createExpoSQLiteDriver } from 'pouchdb-sqlite-driver-expo';

import { log } from '@infra/logging/log';

// PouchDB trial (#21) — throwaway code on a branch that is never merged.
// Local copy: PouchDB stored in expo-sqlite (available in Expo Go).
// Remote: a CouchDB running on the developer's PC (see docs of the trial).

const TAG = 'PouchTrial';
const LOCAL_NAME = 'pouch-essai';

// The adapter's own plugin signature is narrower than @types/pouchdb-core's Plugin type.
const Pouch = PouchDB.plugin(HttpPouch)
  .plugin(replication)
  .plugin(genericSQLitePlugin as unknown as PouchDB.Plugin);

export interface TrialContent {
  title?: string;
  updated_at?: string;
}

export type TrialDoc = PouchDB.Core.ExistingDocument<TrialContent> & {
  _conflicts?: string[];
};

let localDb: PouchDB.Database<TrialContent> | null = null;

function getLocalDb(): PouchDB.Database<TrialContent> {
  if (!localDb) {
    const options: GenericSQLitePouchOptions = {
      adapter: GENERIC_SQLITE_ADAPTER,
      sqlite: { driver: createExpoSQLiteDriver() },
    };
    localDb = new Pouch<TrialContent>(LOCAL_NAME, options);
    log.info(TAG, `Local PouchDB "${LOCAL_NAME}" opened on expo-sqlite`);
  }
  return localDb;
}

// ─────────────────────────────────────────────
// Local reads and writes
// ─────────────────────────────────────────────

export async function listDocs(): Promise<TrialDoc[]> {
  const result = await getLocalDb().allDocs({ include_docs: true, conflicts: true });
  return result.rows
    .filter(row => !row.id.startsWith('_design/') && row.doc)
    .map(row => row.doc as TrialDoc);
}

export async function putDoc(id: string, content: TrialContent): Promise<void> {
  await getLocalDb().put({ _id: id, ...content });
}

export async function updateDoc(id: string, changes: TrialContent): Promise<void> {
  const db = getLocalDb();
  const current = await db.get(id);
  await db.put({ ...current, ...changes });
}

/**
 * Resolves a conflict by keeping the version PouchDB shows (the deterministic winner)
 * and deleting the competing revisions. Returns how many revisions were removed.
 */
export async function keepWinningRevision(id: string): Promise<number> {
  const db = getLocalDb();
  const doc = (await db.get(id, { conflicts: true })) as TrialDoc;
  const losers = doc._conflicts ?? [];
  for (const rev of losers) {
    await db.remove(id, rev);
  }
  return losers.length;
}

/** Reads one specific revision of a document (e.g. a version set aside by a conflict). */
export async function getRevision(id: string, rev: string): Promise<TrialDoc> {
  return (await getLocalDb().get(id, { rev })) as TrialDoc;
}

/**
 * Resolves a conflict by keeping a version set aside: its content is written as a new
 * revision on top of the current winner (so it becomes the winner everywhere), then the
 * competing revisions are deleted.
 */
export async function keepConflictingRevision(id: string, chosenRev: string): Promise<void> {
  const db = getLocalDb();
  const winner = (await db.get(id, { conflicts: true })) as TrialDoc;
  const chosen = await getRevision(id, chosenRev);
  await db.put({ ...chosen, _id: id, _rev: winner._rev });
  for (const rev of winner._conflicts ?? []) {
    await db.remove(id, rev);
  }
}

/** Returns the number of documents PouchDB refused. */
export async function putDocs(docs: ({ _id: string } & TrialContent)[]): Promise<number> {
  const results = await getLocalDb().bulkDocs(docs);
  return results.filter(r => 'error' in r && r.error).length;
}

export async function destroyLocal(): Promise<void> {
  await getLocalDb().destroy();
  localDb = null;
  log.info(TAG, 'Local PouchDB destroyed');
}

// ─────────────────────────────────────────────
// Replication with the remote CouchDB
// ─────────────────────────────────────────────

export interface RemoteConfig {
  url: string;
  username: string;
  password: string;
}

export type SyncState = 'stopped' | 'active' | 'paused' | 'offline' | 'error';

export interface SyncListener {
  onState: (state: SyncState, detail?: string) => void;
  onChange: (direction: 'push' | 'pull', docCount: number) => void;
}

export function readRemoteConfig(): RemoteConfig | null {
  const url = process.env.EXPO_PUBLIC_POUCH_TRIAL_URL;
  const username = process.env.EXPO_PUBLIC_POUCH_TRIAL_USER;
  const password = process.env.EXPO_PUBLIC_POUCH_TRIAL_PASSWORD;
  if (!url || !username || !password) return null;
  return { url, username, password };
}

function describe(error: unknown): string {
  if (error && typeof error === 'object') {
    const e = error as { status?: number; name?: string; message?: string; reason?: string };
    const parts = [e.status, e.name, e.reason ?? e.message].filter(Boolean);
    if (parts.length > 0) return parts.join(' — ');
  }
  return String(error);
}

// On iOS, Expo's fetch keeps CouchDB responses in an HTTP cache and revalidates them. When
// CouchDB answers "304 Not Modified", PouchDB receives a replication checkpoint without its
// `_id` and fails to save it ("412 missing_id"): the push restarted in a loop from the
// beginning, so changes beyond the first batch (100 documents) never left the phone.
// Expo's fetch ignores the `cache` option, so each GET gets a unique `_` parameter instead
// (CouchDB ignores it) and never matches a cached response.
let requestCounter = 0;

function fetchWithoutCache(url: string | Request, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase();
  if (typeof url !== 'string' || method !== 'GET') return fetch(url, init);
  requestCounter += 1;
  const separator = url.includes('?') ? '&' : '?';
  return fetch(`${url}${separator}_=${Date.now()}-${requestCounter}`, init);
}

type RetryEmitter = { on(event: 'requestError', handler: (error: unknown) => void): unknown };

/** Starts a live two-way replication. Returns a function that stops it. */
export function startSync(remote: RemoteConfig, listener: SyncListener): () => void {
  const remoteDb = new Pouch<TrialContent>(remote.url, {
    auth: { username: remote.username, password: remote.password },
    fetch: fetchWithoutCache,
  });
  const handler = getLocalDb().sync(remoteDb, { live: true, retry: true });
  log.info(TAG, `Sync started with ${remote.url}`);

  // Sync does not forward the errors that make one direction retry: log them.
  const directions = handler as unknown as Record<'push' | 'pull', RetryEmitter>;
  for (const direction of ['push', 'pull'] as const) {
    directions[direction].on('requestError', error =>
      log.warn(TAG, `Sync ${direction} retrying after an error`, describe(error)),
    );
  }

  handler
    .on('change', info => listener.onChange(info.direction, info.change.docs.length))
    .on('active', () => listener.onState('active'))
    .on('paused', error =>
      error ? listener.onState('offline', describe(error)) : listener.onState('paused'),
    )
    .on('denied', error => listener.onState('error', `Refusé : ${describe(error)}`))
    .on('error', error => {
      log.error(TAG, 'Sync failed', describe(error));
      listener.onState('error', describe(error));
    });

  return () => {
    handler.cancel();
    log.info(TAG, 'Sync stopped');
  };
}
