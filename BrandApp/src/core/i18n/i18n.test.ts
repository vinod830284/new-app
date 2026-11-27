import { AppError, type AppErrorKind } from '@/core/errors/AppError';
import { toUserMessage } from '@/core/errors/userMessage';

import en from './locales/en.json';
import { t } from './i18n';

const KINDS: AppErrorKind[] = [
  'network',
  'timeout',
  'cancelled',
  'unauthorized',
  'forbidden',
  'not_found',
  'validation',
  'contract',
  'server',
  'unknown',
];

describe('i18n', () => {
  it('has a translated, user-safe message for every error kind', () => {
    for (const kind of KINDS) {
      const message = toUserMessage(new AppError(kind, 'internal detail that must not leak'));
      expect(message).toBe(en.errors[kind]);
      expect(message).not.toContain('internal detail');
    }
  });

  it('interpolates values without HTML escaping (React Native renders text safely)', () => {
    expect(t('shop.bySeller', { seller: "O'Brien & Co" })).toBe("by O'Brien & Co");
  });

  it('has no empty translations', () => {
    const walk = (node: unknown, path: string): string[] =>
      typeof node === 'string'
        ? node.trim()
          ? []
          : [path]
        : Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
            walk(v, `${path}.${k}`),
          );
    expect(walk(en, 'en')).toEqual([]);
  });
});
