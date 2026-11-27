import { AppError } from '@/core/errors/AppError';

import { classifyFailure, shouldRetry } from './queryClient';

describe('shouldRetry', () => {
  it.each(['network', 'timeout', 'server'] as const)('retries transient %s errors', kind => {
    expect(shouldRetry(0, new AppError(kind, 'x'))).toBe(true);
  });

  it.each(['unauthorized', 'forbidden', 'not_found', 'validation', 'contract'] as const)(
    'never retries %s',
    kind => {
      expect(shouldRetry(0, new AppError(kind, 'x'))).toBe(false);
    },
  );

  it('stops after the retry budget', () => {
    expect(shouldRetry(2, new AppError('network', 'x'))).toBe(false);
  });
});

describe('classifyFailure', () => {
  it('treats a rejected login (HTTP 400) as expected, so no false crash report', () => {
    expect(classifyFailure(new AppError('validation', 'login failed', { status: 400 }))).toBe(
      'breadcrumb',
    );
  });

  it.each(['network', 'timeout', 'unauthorized', 'forbidden', 'not_found', 'server'] as const)(
    'records %s as a breadcrumb',
    kind => {
      expect(classifyFailure(new AppError(kind, 'x'))).toBe('breadcrumb');
    },
  );

  it('does not double-report contract violations (httpClient reports them at the source)', () => {
    expect(classifyFailure(new AppError('contract', 'bad shape'))).toBe('breadcrumb');
  });

  it('reports genuinely unexpected failures', () => {
    expect(classifyFailure(new TypeError('undefined is not a function'))).toBe('report');
    expect(classifyFailure(new AppError('unknown', 'x'))).toBe('report');
  });

  it('ignores cancellations', () => {
    expect(classifyFailure(new AppError('cancelled', 'x'))).toBe('ignore');
  });
});
