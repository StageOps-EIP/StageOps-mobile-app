import { type ReactNode, useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { openDatabase } from '@infra/db/db';
import { migrate } from '@infra/db/migrations';
import { seedIfEmpty } from '@infra/db/seed';
import { log } from '@infra/logging/log';
import { restoreSession } from '@features/auth/usecases/authUsecases';

const TAG = 'AppProviders';

interface Props {
  children: ReactNode;
}

/**
 * Wraps the entire app tree.
 * Initialises the SQLite database, runs migrations and reopens the saved session
 * before rendering children. Shows a loading indicator until then.
 */
export function AppProviders({ children }: Props) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        await openDatabase();
        await migrate();
        await seedIfEmpty();
        await restoreSession();
        if (!cancelled) setReady(true);
      } catch (err) {
        log.error(TAG, 'DB init failed', err);
        // In a real app: surface an error screen here
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#2563eb" />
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
    backgroundColor: '#f9fafb',
  },
});
