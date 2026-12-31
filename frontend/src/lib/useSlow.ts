import { useEffect, useState } from "react";

/** True once `active` has lasted a few seconds. Free hosting sleeps when idle, so a first request can be slow. */
export function useSlow(active: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [active]);
  return slow;
}
