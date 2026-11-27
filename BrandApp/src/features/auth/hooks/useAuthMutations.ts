import { useMutation } from '@tanstack/react-query';

import { analytics } from '@/core/analytics/analytics';
import { toAppError } from '@/core/errors/AppError';

import { authService } from '../model/authService';
import { isAuthError } from '../model/errors';
import type { ExternalProvider } from '../model/externalSignIn';
import type { SellerStatus } from '../model/types';

const failureReason = (error: unknown) =>
  isAuthError(error) ? error.code : toAppError(error).kind;

export function useRequestOtp() {
  return useMutation({
    mutationKey: ['auth', 'request-otp'],
    mutationFn: (phone: string) => authService.requestOtp(phone),
    onSuccess: () => analytics.track('otp_requested', {}),
    onError: error => analytics.track('login_failed', { reason: failureReason(error) }),
  });
}

export function useVerifyOtp() {
  return useMutation({
    mutationKey: ['auth', 'verify-otp'],
    mutationFn: (input: { challengeId: string; code: string }) => authService.verifyOtp(input),
    onSuccess: result => {
      if (result.status === 'signed_in')
        analytics.track('login_succeeded', { method: 'phone_otp' });
    },
    onError: error => analytics.track('login_failed', { reason: failureReason(error) }),
  });
}

export function useCompleteRegistration() {
  return useMutation({
    mutationKey: ['auth', 'complete-registration'],
    mutationFn: (input: { registrationToken: string; displayName: string }) =>
      authService.completeRegistration(input),
    onSuccess: () => analytics.track('sign_up_completed', { method: 'phone_otp' }),
    onError: error => analytics.track('login_failed', { reason: failureReason(error) }),
  });
}

export function useExternalSignIn() {
  return useMutation({
    mutationKey: ['auth', 'external-sign-in'],
    mutationFn: (provider: ExternalProvider) => authService.signInWith(provider),
  });
}

export function useApplyForSeller() {
  return useMutation({
    mutationKey: ['auth', 'apply-for-seller'],
    mutationFn: (storeName: string) => authService.applyForSeller(storeName),
    onSuccess: () => analytics.track('seller_application_submitted', {}),
  });
}

/** DEV ONLY: simulates the admin decision. */
export function useDecideSellerApplication() {
  return useMutation({
    mutationKey: ['auth', 'decide-seller-application'],
    mutationFn: (decision: Extract<SellerStatus, 'approved' | 'rejected'>) =>
      authService.decideSellerApplication(decision),
  });
}
