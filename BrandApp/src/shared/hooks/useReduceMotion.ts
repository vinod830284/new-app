import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * The OS "reduce motion" setting, read once per process and kept current. Components get the cached
 * value synchronously, so animations can be skipped without waiting for a promise.
 */
let cached = false;
let loaded: Promise<void> | null = null;
const listeners = new Set<(value: boolean) => void>();

function load(): Promise<void> {
  loaded ??= AccessibilityInfo.isReduceMotionEnabled()
    .then(value => {
      cached = value;
      listeners.forEach(listener => listener(value));
    })
    .catch(() => undefined);
  return loaded;
}

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(cached);
  useEffect(() => {
    listeners.add(setReduce);
    load().catch(() => undefined);
    setReduce(cached);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      cached = value;
      listeners.forEach(listener => listener(value));
    });
    return () => {
      listeners.delete(setReduce);
      sub.remove();
    };
  }, []);
  return reduce;
}

/** Test seam. */
export function resetReduceMotionForTests(): void {
  cached = false;
  loaded = null;
}
