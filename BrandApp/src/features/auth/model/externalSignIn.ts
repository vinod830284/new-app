import { AuthError } from './errors';
import type { AuthResult } from './types';

/**
 * Google and Apple sign-in (phone + OTP is the primary method). The buttons are built and hidden
 * behind remote flags (`authGoogle`, `authApple`). Each provider plugs in here once its SDK and
 * credentials are configured; until then sign-in reports `provider_unavailable`.
 */
export type ExternalProvider = 'google' | 'apple';

export interface ExternalSignInProvider {
  id: ExternalProvider;
  signIn(): Promise<AuthResult>;
}

const providers: Partial<Record<ExternalProvider, ExternalSignInProvider>> = {};

export function registerSignInProvider(provider: ExternalSignInProvider): void {
  providers[provider.id] = provider;
}

export function signInWithProvider(id: ExternalProvider): Promise<AuthResult> {
  const provider = providers[id];
  if (!provider) {
    return Promise.reject(new AuthError('provider_unavailable'));
  }
  return provider.signIn();
}
