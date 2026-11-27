import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, onSessionExpired, refreshSession, setAccessToken } from '../lib/api';
import { user as userSchema, type User } from '../lib/schemas';

type Status = 'restoring' | 'signed_out' | 'signed_in';
export type Role = 'buyer' | 'seller';

interface Session {
  status: Status;
  user: User | null;
  role: Role;
  can: (permission: string) => boolean;
  signedIn: (user: User, accessToken: string) => void;
  reloadUser: () => Promise<void>;
  setRole: (role: Role) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);
const ROLE_KEY = 'brandapp.role'; // a UI preference, not a secret

function storedRole(): Role {
  try {
    return localStorage.getItem(ROLE_KEY) === 'seller' ? 'seller' : 'buyer';
  } catch {
    return 'buyer';
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>('restoring');
  const [user, setUser] = useState<User | null>(null);
  const [role, setRoleState] = useState<Role>(storedRole);

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus('signed_out');
    queryClient.clear(); // never show the previous user's data
  }, [queryClient]);

  // Restore: the httpOnly refresh cookie (if any) gives a new access token.
  useEffect(() => {
    onSessionExpired(clear);
    let cancelled = false;
    void (async () => {
      const token = await refreshSession();
      if (cancelled) return;
      if (!token) return setStatus('signed_out');
      try {
        const me = await api('/v1/me', { schema: userSchema });
        if (!cancelled) {
          setUser(me);
          setStatus('signed_in');
        }
      } catch {
        if (!cancelled) clear();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clear]);

  const value = useMemo<Session>(() => {
    const can = (permission: string) => user?.permissions.includes(permission) ?? false;
    return {
      status,
      user,
      // Seller mode only with the server's permission (like the app's effectiveRole).
      role: role === 'seller' && can('seller:dashboard') ? 'seller' : 'buyer',
      can,
      signedIn: (next, accessToken) => {
        setAccessToken(accessToken);
        queryClient.clear();
        setUser(next);
        setStatus('signed_in');
      },
      reloadUser: async () => setUser(await api('/v1/me', { schema: userSchema })),
      setRole: next => {
        setRoleState(next);
        try {
          localStorage.setItem(ROLE_KEY, next);
        } catch {
          /* private mode: role resets on reload */
        }
      },
      signOut: async () => {
        await api('/v1/auth/logout', { method: 'POST', auth: false }).catch(() => undefined);
        clear();
      },
    };
  }, [status, user, role, queryClient, clear]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession outside SessionProvider');
  return session;
}
