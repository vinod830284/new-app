import { useMutation } from '@tanstack/react-query';

import { analytics } from '@/core/analytics/analytics';
import { toAppError } from '@/core/errors/AppError';

import type { Credentials } from '../api/authApi';
import { authService } from '../model/authService';

export function useLogin() {
  return useMutation({
    mutationKey: ['auth', 'login'],
    mutationFn: (credentials: Credentials) => authService.signIn(credentials),
    onSuccess: () => analytics.track('login_succeeded', { method: 'password' }),
    onError: error => analytics.track('login_failed', { reason: toAppError(error).kind }),
  });
}
