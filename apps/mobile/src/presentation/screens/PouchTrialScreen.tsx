import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { RootStackScreenProps } from '@presentation/navigation/types';
import {
  createManyTrialDocs,
  createTrialDoc,
  editTrialDoc,
  keepOtherTrialVersion,
  loadTrialDocs,
  resolveTrialConflict,
  resetTrialDb,
  startTrialSync,
  stopTrialSync,
  trialRemoteUrl,
  type TrialDocView,
  type TrialSyncState,
} from '@features/pouchTrial/usecases/pouchTrialUsecases';

// PouchDB trial (#21) — throwaway screen on a branch that is never merged.

const SYNC_META: Record<TrialSyncState, { label: string; color: string }> = {
  stopped: { label: 'Arrêtée', color: '#94a3b8' },
  active: { label: 'En cours…', color: '#38bdf8' },
  paused: { label: 'À jour', color: '#22c55e' },
  offline: { label: 'Hors ligne — en attente du réseau', color: '#f59e0b' },
  error: { label: 'Erreur', color: '#ef4444' },
};

const VOLUME = 1000;
const MAX_ROWS = 200;

function errorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as { message?: string; reason?: string; name?: string };
    return e.reason ?? e.message ?? e.name ?? String(err);
  }
  return String(err);
}

function Button({
  label,
  onPress,
  disabled,
  variant = 'default',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'default' | 'primary' | 'danger';
}) {
  return (
    <TouchableOpacity
      style={[
        styles.btn,
        variant === 'primary' && styles.btnPrimary,
        variant === 'danger' && styles.btnDanger,
        disabled && styles.btnDisabled,
      ]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[styles.btnText, variant === 'primary' && styles.btnTextDark]}>{label}</Text>
    </TouchableOpacity>
  );
}

type Props = RootStackScreenProps<'PouchTrial'>;

export function PouchTrialScreen(_: Props) {
  const insets = useSafeAreaInsets();
  const remoteUrl = trialRemoteUrl();

  const [docs, setDocs] = useState<TrialDocView[]>([]);
  const [syncState, setSyncState] = useState<TrialSyncState>('stopped');
  const [syncDetail, setSyncDetail] = useState<string | null>(null);
  const [sent, setSent] = useState(0);
  const [received, setReceived] = useState(0);
  const [measure, setMeasure] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const result = await loadTrialDocs();
    setDocs(result.docs);
    return result;
  }, []);

  // First read of the local copy: works without network (persistence test).
  useEffect(() => {
    let cancelled = false;
    loadTrialDocs()
      .then(result => {
        if (cancelled) return;
        setDocs(result.docs);
        setMeasure(`Copie locale lue en ${result.ms} ms`);
      })
      .catch(err => {
        if (!cancelled) setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Never leave a replication running once the screen is closed.
  useEffect(() => () => stopTrialSync(), []);

  const run = async (action: () => Promise<string | null | void>) => {
    setBusy(true);
    setError(null);
    try {
      const message = await action();
      if (message) setMeasure(message);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleSync = () => {
    setError(null);
    if (syncState !== 'stopped') {
      stopTrialSync();
      setSyncState('stopped');
      setSyncDetail(null);
      return;
    }
    // Measures the first catch-up: from the start until PouchDB reports it is up to date.
    const startedAt = Date.now();
    let caughtUp = false;
    try {
      startTrialSync({
        onState: (state, detail) => {
          setSyncState(state);
          setSyncDetail(detail ?? null);
          if (state === 'paused' && !caughtUp) {
            caughtUp = true;
            setMeasure(`Synchro terminée en ${Date.now() - startedAt} ms`);
          }
        },
        onChange: (direction, count) => {
          if (direction === 'push') setSent(n => n + count);
          else setReceived(n => n + count);
          refresh().catch(err => setError(errorMessage(err)));
        },
      });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const meta = SYNC_META[syncState];
  const conflictCount = docs.filter(d => d.conflicts > 0).length;

  const header = (
    <View style={styles.header}>
      <Text style={styles.warning}>Écran temporaire de l’essai #21 — jamais livré.</Text>

      {/* Sync card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Synchronisation</Text>
        <Text style={styles.small} numberOfLines={1}>
          {remoteUrl ?? 'Serveur non configuré (.env)'}
        </Text>
        <View style={styles.row}>
          <View style={[styles.dot, { backgroundColor: meta.color }]} />
          <Text style={[styles.state, { color: meta.color }]}>{meta.label}</Text>
        </View>
        {syncDetail ? <Text style={styles.small}>{syncDetail}</Text> : null}
        <Text style={styles.small}>
          Envoyées : {sent} · Reçues : {received}
        </Text>
        <Button
          label={syncState === 'stopped' ? 'Démarrer la synchro' : 'Arrêter la synchro'}
          onPress={toggleSync}
          variant="primary"
          disabled={busy || !remoteUrl}
        />
      </View>

      {/* Local copy card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Copie locale du téléphone</Text>
        <Text style={styles.small}>
          {docs.length} fiche(s)
          {conflictCount > 0 ? ` · ${conflictCount} en conflit` : ''}
        </Text>
        {measure ? <Text style={styles.measure}>{measure}</Text> : null}
        <View style={styles.buttons}>
          <Button label="Créer une fiche" disabled={busy} onPress={() => run(createTrialDoc)} />
          <Button
            label={`Créer ${VOLUME} fiches`}
            disabled={busy}
            onPress={() =>
              run(async () => {
                const { ms, refused } = await createManyTrialDocs(VOLUME);
                return `${VOLUME} fiches créées en ${ms} ms${refused ? ` (${refused} refusées)` : ''}`;
              })
            }
          />
          <Button
            label="Relire la copie locale"
            disabled={busy}
            onPress={() =>
              run(async () => {
                const { ms, docs: all } = await loadTrialDocs();
                return `${all.length} fiches relues en ${ms} ms`;
              })
            }
          />
          <Button
            label="Vider la copie locale"
            variant="danger"
            disabled={busy}
            onPress={() =>
              run(async () => {
                await resetTrialDb();
                setSyncState('stopped');
                setSyncDetail(null);
                return 'Copie locale supprimée (le serveur garde ses fiches)';
              })
            }
          />
        </View>
        {busy ? <ActivityIndicator color="#38bdf8" /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      {docs.length > MAX_ROWS ? (
        <Text style={styles.small}>
          {MAX_ROWS} premières fiches affichées sur {docs.length}
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      style={styles.root}
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
      data={docs.slice(0, MAX_ROWS)}
      keyExtractor={item => item.id}
      ListHeaderComponent={header}
      ListEmptyComponent={<Text style={styles.small}>Aucune fiche sur le téléphone.</Text>}
      renderItem={({ item }) => (
        <View style={styles.docRow}>
          <View style={styles.docInfo}>
            <Text style={styles.docTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.docMeta} numberOfLines={1}>
              version {item.rev.slice(0, 10)} · {item.id}
            </Text>
            {item.otherVersions.map(other => (
              <Text key={other.rev} style={styles.conflict}>
                ⚠ Conflit, autre version : « {other.title} » ({other.rev.slice(0, 10)})
              </Text>
            ))}
          </View>
          <View style={styles.rowButtons}>
            <Button
              label="Modifier"
              disabled={busy}
              onPress={() => run(() => editTrialDoc(item.id))}
            />
            {item.conflicts > 0 ? (
              <Button
                label="Garder cette version"
                disabled={busy}
                onPress={() => run(() => resolveTrialConflict(item.id))}
              />
            ) : null}
            {item.otherVersions.length === 1 ? (
              <Button
                label="Garder l’autre version"
                disabled={busy}
                onPress={() => run(() => keepOtherTrialVersion(item.id, item.otherVersions[0].rev))}
              />
            ) : null}
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a' },
  header: { gap: 12, marginBottom: 12 },
  warning: { color: '#f59e0b', fontSize: 12, fontWeight: '600' },
  card: { backgroundColor: '#1e293b', borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { color: '#f1f5f9', fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  state: { fontSize: 15, fontWeight: '700' },
  small: { color: '#94a3b8', fontSize: 12 },
  measure: { color: '#38bdf8', fontSize: 13, fontWeight: '600' },
  error: { color: '#f87171', fontSize: 13 },
  buttons: { gap: 8 },
  btn: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0f172a',
    alignItems: 'center',
  },
  btnPrimary: { backgroundColor: '#38bdf8', borderColor: '#38bdf8' },
  btnDanger: { borderColor: '#7f1d1d' },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: '#e2e8f0', fontSize: 14, fontWeight: '600' },
  btnTextDark: { color: '#0f172a' },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  docInfo: { flex: 1, gap: 2 },
  rowButtons: { gap: 6 },
  docTitle: { color: '#e2e8f0', fontSize: 14, fontWeight: '500' },
  docMeta: { color: '#64748b', fontSize: 11 },
  conflict: { color: '#f59e0b', fontSize: 12, fontWeight: '600' },
});
