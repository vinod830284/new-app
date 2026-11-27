/**
 * When the app re-locks (MASVS-AUTH). Pure function so the timing rules are exhaustively testable.
 *
 * - Backgrounded for at least BACKGROUND_GRACE_MS → lock on return (quick app switches are fine).
 * - No touch interaction for IDLE_TIMEOUT_MS while in the foreground → lock.
 * - The device clock moved BACKWARDS past a recorded timestamp → lock. Otherwise setting the
 *   clock back (no passcode needed in system settings) would make every elapsed time negative
 *   and the lock would never engage.
 */
export const APP_LOCK_POLICY = {
  backgroundGraceMs: 30_000,
  idleTimeoutMs: 5 * 60_000,
  idleCheckIntervalMs: 15_000,
} as const;

export interface LockTiming {
  now: number;
  /** When the app went to the background; null while in the foreground. */
  backgroundedAt: number | null;
  lastInteractionAt: number;
}

export function shouldLock(timing: LockTiming, policy = APP_LOCK_POLICY): boolean {
  const clockMovedBack =
    timing.now < timing.lastInteractionAt ||
    (timing.backgroundedAt !== null && timing.now < timing.backgroundedAt);
  if (clockMovedBack) {
    return true;
  }
  if (
    timing.backgroundedAt !== null &&
    timing.now - timing.backgroundedAt >= policy.backgroundGraceMs
  ) {
    return true;
  }
  return timing.now - timing.lastInteractionAt >= policy.idleTimeoutMs;
}
