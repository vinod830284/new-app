import { create } from 'zustand';

import type { SessionStatus, User } from './types';

/**
 * Global CLIENT state for the session: status + current user.
 * Tokens are deliberately NOT here (they live in secure storage + authService
 * memory) so no component can read or accidentally log them.
 * Only authService writes to this store.
 */
interface SessionState {
  status: SessionStatus;
  user: User | null;
}

interface SessionActions {
  setAuthenticated: (user: User | null) => void;
  setUnauthenticated: () => void;
}

export const useSessionStore = create<SessionState & SessionActions>()(set => ({
  status: 'restoring',
  user: null,
  setAuthenticated: user => set({ status: 'authenticated', user }),
  setUnauthenticated: () => set({ status: 'unauthenticated', user: null }),
}));

// Narrow selectors: components re-render only when the slice they use changes.
export const useSessionStatus = () => useSessionStore(state => state.status);
export const useCurrentUser = () => useSessionStore(state => state.user);
