import { useEffect, useState } from "preact/hooks";

/**
 * Whole seconds left of `ms`, counted from the moment `key` changed (the server sends how long is
 * left, so clocks do not have to agree). Null while there is nothing to count.
 */
export function useCountdown(ms: number | null, key: string | number): number | null {
  const [end, setEnd] = useState<number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (ms === null) return setEnd(null);
    setEnd(Date.now() + ms);
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, [key, ms === null]);
  if (ms === null) return null;
  return Math.max(0, Math.ceil(((end ?? Date.now() + ms) - Date.now()) / 1000));
}
