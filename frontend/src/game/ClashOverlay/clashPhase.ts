import type { GameViewState } from '../reducer';
import type { ClashPhase, PlayerColor } from '../types';

// Empty display names should fall through to the username, so `??` alone is not
// enough; this keeps the first non-empty string without turning a blank label into
// a blank result card.
export function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    if (value) return value;
  }
  return undefined;
}

export function phaseAt(clash: NonNullable<GameViewState['clash']>, clock: number): ClashPhase {
  if (clock < clash.announceDeadline) return 'announce';
  if (clock < clash.countdownDeadline) return 'countdown';
  return 'pressing'; // press window is [countdownDeadline, pressDeadline); after that the result prop shows
}

// Player identity colors for the plates/bars. Theme-aware CSS vars (defined per era
// in `styles/themes/*/theme.css`) so the clash matches the active theme; the hex
// fallbacks are the 80s defaults.
export const CLASH_COLORS: Record<PlayerColor, string> = {
  red: 'var(--clash-red, #e05050)',
  green: 'var(--clash-green, #5fd08a)',
  yellow: 'var(--clash-yellow, #f0d18a)',
  blue: 'var(--clash-blue, #4a92e0)',
};

// The two key sets, mirrored from the engine (clash.ts ATTACKER_KEYS /
// DEFENDER_KEYS). The server now deals the pads; these pools are only the
// deterministic fallback for a clash persisted before the pad arrays existed.
export const ATTACKER_KEYS = ['u', 'i', 'o', 'h', 'j', 'k', 'b', 'n', 'm'];
export const DEFENDER_KEYS = ['q', 'w', 'e', 'a', 's', 'd', 'z', 'x', 'c'];

// ── Touch input (tablet) ───────────────────────────────────────────────────
// Sized in CSS lengths so the pad scales with the device: 3 cm per circle, with a
// 1 cm edge buffer added to the safe-area inset. The gap is inert empty space.
export const TOUCH_BUTTON = '3cm';
export const TOUCH_GAP = '1cm';
export const TOUCH_EDGE_BUFFER = '1cm';

// A pre-deploy clash has no pad arrays. Rebuild a stable four-letter pad from the
// live required key and the side's own pool: no Math.random, so a reload paints the
// same cells. Delete this once no stored clash can predate the server-dealt pads.
export function legacyPad(side: 'defender' | 'attacker', acceptKey: string): string[] {
  const pool = [...(side === 'attacker' ? ATTACKER_KEYS : DEFENDER_KEYS)];
  const found = pool.indexOf(acceptKey);
  const start = found >= 0 ? found : 0;
  return Array.from({ length: 4 }, (_, index) => pool[(start + index) % pool.length]);
}
