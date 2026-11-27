import { useMutation } from '@tanstack/react-query';

import { authService } from '../model/authService';

export function useLogout() {
  return useMutation({
    mutationKey: ['auth', 'logout'],
    mutationFn: () => authService.signOut('user'),
  });
}
