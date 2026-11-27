import { APP_LOCK_POLICY, shouldLock } from './lockPolicy';

const now = 1_000_000_000;
const { backgroundGraceMs, idleTimeoutMs } = APP_LOCK_POLICY;

describe('shouldLock', () => {
  it.each([
    [
      'quick app switch',
      { backgroundedAt: now - (backgroundGraceMs - 1), lastInteractionAt: now - 10 },
      false,
    ],
    [
      'background grace exceeded',
      { backgroundedAt: now - backgroundGraceMs, lastInteractionAt: now - 10 },
      true,
    ],
    ['active and recently used', { backgroundedAt: null, lastInteractionAt: now - 1_000 }, false],
    [
      'idle timeout reached',
      { backgroundedAt: null, lastInteractionAt: now - idleTimeoutMs },
      true,
    ],
    [
      'clock set back while backgrounded',
      { backgroundedAt: now + 60_000, lastInteractionAt: now - 10 },
      true,
    ],
    [
      'clock set back while in the foreground',
      { backgroundedAt: null, lastInteractionAt: now + 60_000 },
      true,
    ],
  ])('%s', (_label, timing, expected) => {
    expect(shouldLock({ now, ...timing })).toBe(expected);
  });
});
