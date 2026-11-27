/**
 * Public API of the auth feature. Other modules import ONLY from here
 * (enforced by ESLint `no-restricted-imports`).
 */
export { LoginScreen } from './screens/LoginScreen';
export { authService } from './model/authService';
export {
  useSessionStatus,
  useCurrentUser,
  useActiveRole,
  getSessionUser,
} from './model/sessionStore';
export { can, assertCan, PERMISSIONS } from './model/permissions';
export { AuthError, isAuthError } from './model/errors';
export { authErrorMessage } from './model/authMessages';
export { formatPhone } from './model/phone';
export { useLogout } from './hooks/useLogout';
export { useApplyForSeller, useDecideSellerApplication } from './hooks/useAuthMutations';
export { seedDemoAccounts, purgeExpiredSessions, devAdminAvailable } from './data';
export type { User, Role, SessionStatus, SellerProfile, SellerStatus } from './model/types';
export type { Permission } from './model/permissions';
