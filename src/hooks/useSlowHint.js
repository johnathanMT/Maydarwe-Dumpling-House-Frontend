import { useEffect, useState } from 'react';

/**
 * True once `active` has stayed true for `delayMs`; false again as soon as it stops.
 * Used to explain a slow first request while the backend on Render wakes up.
 * @param {boolean} active
 * @param {number} [delayMs]
 * @returns {boolean}
 */
export function useSlowHint(active, delayMs = 5000) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setTimeout(() => setSlow(true), delayMs);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [active, delayMs]);

  return slow;
}
