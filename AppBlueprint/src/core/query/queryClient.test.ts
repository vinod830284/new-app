import { AppError } from '@/core/errors/AppError';

import { shouldRetry } from './queryClient';

describe('shouldRetry', () => {
  it.each(['network', 'timeout', 'server'] as const)('retries transient %s errors', kind => {
    expect(shouldRetry(0, new AppError(kind, 'x'))).toBe(true);
  });

  it.each(['unauthorized', 'forbidden', 'not_found', 'validation'] as const)(
    'never retries %s',
    kind => {
      expect(shouldRetry(0, new AppError(kind, 'x'))).toBe(false);
    },
  );

  it('stops after the retry budget', () => {
    expect(shouldRetry(2, new AppError('network', 'x'))).toBe(false);
  });
});
