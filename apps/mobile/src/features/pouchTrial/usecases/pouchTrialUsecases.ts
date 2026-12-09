import {
  destroyLocal,
  getRevision,
  keepConflictingRevision,
  keepWinningRevision,
  listDocs,
  putDoc,
  putDocs,
  readRemoteConfig,
  startSync,
  updateDoc,
  type SyncListener,
  type SyncState,
} from '@infra/pouch/trialDb';
import { uuid } from '@shared/ids';
import { formatClock } from '@shared/time';

// PouchDB trial (#21) — throwaway code on a branch that is never merged.

export type TrialSyncState = SyncState;
export type TrialSyncListener = SyncListener;

export interface TrialDocView {
  id: string;
  rev: string;
  title: string;
  conflicts: number;
  /** Versions set aside by a conflict, waiting for a decision. */
  otherVersions: { rev: string; title: string }[];
}

const NO_TITLE = '(sans titre)';

/** Same id shape as the backend contract (`incident::<uuid>`, ADR-0002). */
function newId(): string {
  return `essai::${uuid()}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

export async function loadTrialDocs(): Promise<{ docs: TrialDocView[]; ms: number }> {
  const start = Date.now();
  const docs = await listDocs();
  const ms = Date.now() - start;
  const views = await Promise.all(
    docs.map(async doc => {
      const conflictRevs = doc._conflicts ?? [];
      const otherVersions = await Promise.all(
        conflictRevs.map(async rev => ({
          rev,
          title: (await getRevision(doc._id, rev)).title ?? NO_TITLE,
        })),
      );
      return {
        id: doc._id,
        rev: doc._rev,
        title: doc.title ?? NO_TITLE,
        conflicts: conflictRevs.length,
        otherVersions,
      };
    }),
  );
  return { ms, docs: views };
}

export async function createTrialDoc(): Promise<void> {
  await putDoc(newId(), {
    title: `Créée sur le téléphone à ${formatClock(Date.now())}`,
    updated_at: nowIso(),
  });
}

export async function editTrialDoc(id: string): Promise<void> {
  await updateDoc(id, {
    title: `Modifiée sur le téléphone à ${formatClock(Date.now())}`,
    updated_at: nowIso(),
  });
}

/** Keeps the displayed version of a conflicted document and drops the others. */
export async function resolveTrialConflict(id: string): Promise<string> {
  const removed = await keepWinningRevision(id);
  return `Conflit résolu : ${removed} version(s) écartée(s)`;
}

/** Keeps a version that had been set aside, instead of the displayed one. */
export async function keepOtherTrialVersion(id: string, rev: string): Promise<string> {
  await keepConflictingRevision(id, rev);
  return 'Conflit résolu : l’autre version a été gardée';
}

/** Creates `count` documents in one batch and returns how long it took. */
export async function createManyTrialDocs(count: number): Promise<{ ms: number; refused: number }> {
  const stamp = nowIso();
  const docs = Array.from({ length: count }, (_, i) => ({
    _id: newId(),
    title: `Fiche de volume n°${i + 1}`,
    updated_at: stamp,
  }));
  const start = Date.now();
  const refused = await putDocs(docs);
  return { ms: Date.now() - start, refused };
}

export async function resetTrialDb(): Promise<void> {
  stopTrialSync();
  await destroyLocal();
}

// ─────────────────────────────────────────────
// Sync (one at a time)
// ─────────────────────────────────────────────

let stopCurrentSync: (() => void) | null = null;

export function trialRemoteUrl(): string | null {
  return readRemoteConfig()?.url ?? null;
}

export function startTrialSync(listener: TrialSyncListener): void {
  const remote = readRemoteConfig();
  if (!remote) {
    throw new Error(
      'Configuration absente : renseigner EXPO_PUBLIC_POUCH_TRIAL_URL, _USER et _PASSWORD dans .env',
    );
  }
  stopTrialSync();
  stopCurrentSync = startSync(remote, listener);
  listener.onState('active');
}

export function stopTrialSync(): void {
  stopCurrentSync?.();
  stopCurrentSync = null;
}
