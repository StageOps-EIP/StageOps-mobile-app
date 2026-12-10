import { type ReactNode, useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet, AppState } from 'react-native';
import { openDatabase } from '@infra/db/db';
import { migrate } from '@infra/db/migrations';
import { seedIfEmpty } from '@infra/db/seed';
import { log } from '@infra/logging/log';
import { restoreSession, revalidateSession } from '@features/auth/usecases/authUsecases';
import { StartupErrorScreen } from './StartupErrorScreen';

const TAG = 'AppProviders';

interface Props {
  children: ReactNode;
}

/**
 * Wraps the entire app tree.
 * Initialises the SQLite database, runs migrations and reopens the saved session
 * before rendering children. Shows a loading indicator until then, and an error screen with
 * a retry button if one of these steps fails.
 */
export function AppProviders({ children }: Props) {
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  // Bumped by "Réessayer": restarts the whole sequence. Steps already done are no-ops.
  const [attempt, setAttempt] = useState(0);
  const ready = status === 'ready';

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        await openDatabase();
        await migrate();
        await seedIfEmpty();
        await restoreSession();
        if (!cancelled) setStatus('ready');
      } catch (err) {
        log.error(TAG, 'Startup failed', err);
        if (!cancelled) setStatus('error');
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setStatus('loading');
    setAttempt(a => a + 1);
  };

  // The offline access can expire while the app sits in the background: check on return.
  useEffect(() => {
    if (!ready) return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void revalidateSession();
    });
    return () => subscription.remove();
  }, [ready]);

  if (status === 'error') {
    return <StartupErrorScreen onRetry={retry} />;
  }

  if (!ready) {
    return (
      <View style={styles.loader} accessibilityLabel="Démarrage en cours">
        <ActivityIndicator size="large" color="#f97316" />
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f172a',
  },
});
