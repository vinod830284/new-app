/**
 * Public API of the auth feature. Other modules import ONLY from here
 * (enforced by ESLint `no-restricted-imports`).
 */
export { LoginScreen } from './screens/LoginScreen';
export { authService } from './model/authService';
export { useSessionStatus, useCurrentUser } from './model/sessionStore';
export { useLogout } from './hooks/useLogout';
export type { User, SessionStatus } from './model/types';
