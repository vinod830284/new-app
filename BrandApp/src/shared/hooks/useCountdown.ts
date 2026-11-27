import { useEffect, useState } from 'react';

/** Whole seconds until `targetIso` (0 when passed or missing), updated every second. */
export function useCountdown(targetIso: string | undefined): number {
  const remaining = () =>
    targetIso ? Math.max(0, Math.ceil((new Date(targetIso).getTime() - Date.now()) / 1000)) : 0;
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    setSeconds(remaining());
    if (!targetIso) return undefined;
    const timer = setInterval(() => {
      const next = remaining();
      setSeconds(next);
      if (next === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `remaining` only depends on targetIso
  }, [targetIso]);
  return seconds;
}
