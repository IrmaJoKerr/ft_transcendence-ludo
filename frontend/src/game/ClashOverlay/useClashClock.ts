import { useEffect, useState } from 'react';
import { CLASH_UI_TICK_MS } from '../timing';

// Re-render on a fixed tick for the live bars and countdown. This is the device clock:
// a lane comparing it with an engine deadline must add `serverOffset` first.
export function useNow(ms = CLASH_UI_TICK_MS): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

// Portrait only matters where the touch path is active; a desktop window is never gated.
export function useIsPortrait(touchMode: boolean): boolean {
  const [portrait, setPortrait] = useState(() => {
    if (!touchMode || typeof window === 'undefined') return false;
    return window.matchMedia('(orientation: portrait)').matches;
  });
  useEffect(() => {
    if (!touchMode || typeof window === 'undefined') return;
    const mq = window.matchMedia('(orientation: portrait)');
    const onChange = () => setPortrait(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [touchMode]);
  return portrait;
}
