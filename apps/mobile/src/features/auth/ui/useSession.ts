import { useSyncExternalStore } from 'react';

import {
  getSessionSnapshot,
  subscribeSession,
  type SessionSnapshot,
} from '@features/auth/usecases/authUsecases';

/** Current session state; the component re-renders when the user signs in or out. */
export function useSession(): SessionSnapshot {
  return useSyncExternalStore(subscribeSession, getSessionSnapshot);
}
