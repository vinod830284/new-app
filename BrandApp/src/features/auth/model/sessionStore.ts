import { create } from 'zustand';

import { effectiveRole } from './permissions';
import type { Role, SessionStatus, User } from './types';

/**
 * Global CLIENT state for the session: status, current user and the requested side of the app.
 * Tokens are deliberately NOT here (secure storage + authService memory), so no component can
 * read or accidentally log them. Only authService writes to this store.
 */
interface SessionState {
  status: SessionStatus;
  user: User | null;
  /** Requested mode; the EFFECTIVE role is derived (sellers must be approved). */
  requestedRole: Role;
}

interface SessionActions {
  setAuthenticated: (user: User) => void;
  setLocked: () => void;
  setUnauthenticated: () => void;
  setRestoreFailed: () => void;
  setRestoring: () => void;
  setUser: (user: User) => void;
  setRequestedRole: (role: Role) => void;
}

export const useSessionStore = create<SessionState & SessionActions>()(set => ({
  status: 'restoring',
  user: null,
  requestedRole: 'buyer',
  setAuthenticated: user => set({ status: 'authenticated', user }),
  setLocked: () => set({ status: 'locked', user: null }),
  setUnauthenticated: () => set({ status: 'unauthenticated', user: null, requestedRole: 'buyer' }),
  setRestoreFailed: () => set({ status: 'restore_failed', user: null }),
  setRestoring: () => set({ status: 'restoring', user: null }),
  setUser: user => set({ user }),
  setRequestedRole: requestedRole => set({ requestedRole }),
}));

/**
 * The signed-in user for LOCAL repository adapters: stands in for "the server derives the user from
 * the access token". Screens and hooks never pass a user to a repository.
 */
export const getSessionUser = () => useSessionStore.getState().user;

// Narrow selectors: components re-render only when the slice they use changes.
export const useSessionStatus = () => useSessionStore(state => state.status);
export const useCurrentUser = () => useSessionStore(state => state.user);
export const useActiveRole = () =>
  useSessionStore(state => effectiveRole(state.user, state.requestedRole));
