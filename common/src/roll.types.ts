// The authoritative presentation plan for one roll, shared by the engine and every
// client. It never decides the face, a legal move or a turn: it only says how the die
// should move on the way to the face the engine already chose.

export type RollKind = 'human' | 'pveBot';

// The tail's flop count, its clamp, the direction it falls and the resolved length of
// each flop. An empty `lengths` array is the zero-flop shape: no edge pose and no flop.
export interface RollFlops {
  count: number;
  max: number;
  dir: -1 | 1;
  lengths: number[];
}

export interface RollPlan {
  // Identifies this roll on the wire. `dice_tapped` echoes it, so a late tap can never
  // branch the next roll.
  id: string;
  version: 1;
  kind: RollKind;
  // The roll's whole length from ACCEL's start to the settle. Spelled out rather than
  // recomputed by a client from its own constants.
  totalMs: number;
  accelMs: number;
  spinMs: number;
  slowdownMs: number;
  acuteMs: number;
  acuteSlowdownMs: number;
  spinTurns: number;
  flops: RollFlops;
}

// One wire-safe predicate for the frame and the fallback path. A malformed or
// unknown-version plan is rejected as a whole, never partly believed.
export function isRollPlan(value: unknown): value is RollPlan {
  if (!value || typeof value !== 'object') return false;
  const plan = value as Partial<RollPlan>;
  const flops = plan.flops as Partial<RollFlops> | undefined;
  const numbers = [
    plan.totalMs,
    plan.accelMs,
    plan.spinMs,
    plan.slowdownMs,
    plan.acuteMs,
    plan.acuteSlowdownMs,
    plan.spinTurns,
  ];
  if (plan.version !== 1) return false;
  if (plan.kind !== 'human' && plan.kind !== 'pveBot') return false;
  if (typeof plan.id !== 'string' || plan.id.length === 0 || plan.id.length > 160) return false;
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return false;
  if (!flops || typeof flops !== 'object') return false;
  if (
    typeof flops.count !== 'number' ||
    !Number.isInteger(flops.count) ||
    flops.count < 0 ||
    typeof flops.max !== 'number' ||
    !Number.isInteger(flops.max) ||
    flops.max < flops.count ||
    flops.max > 3 ||
    (flops.dir !== -1 && flops.dir !== 1) ||
    !Array.isArray(flops.lengths) ||
    flops.lengths.length !== flops.count ||
    !flops.lengths.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
  ) {
    return false;
  }
  return true;
}
