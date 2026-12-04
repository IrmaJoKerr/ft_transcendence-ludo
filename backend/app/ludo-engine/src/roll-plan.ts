import type { RollFlops, RollKind, RollPlan } from './__shared__/roll.types';
import {
  DICE_ACCEL_MS,
  DICE_ACUTE_MS,
  DICE_ACUTE_SLOWDOWN_MS,
  DICE_PLAN_FLOP_MS,
  DICE_PLAN_HUMAN_MAX_FLOPS,
  DICE_PLAN_HUMAN_SPIN_TURNS,
  DICE_PLAN_HUMAN_TOTAL_MS,
  DICE_PLAN_PVE_BOT_MAX_FLOPS,
  DICE_PLAN_PVE_BOT_SPIN_TURNS,
  DICE_PLAN_PVE_BOT_TOTAL_MS,
  DICE_PLAN_VERSION,
  DICE_SLOWDOWN_MS,
} from './__shared__/timing.constants';
import { randInt } from './rng';
import type { Rng } from './rng';

// Resolve a flop count's lengths inside its 200 ms-per-flop budget. The tail gets
// shorter as it settles: two flops are 267 + 133, never 200 + 200, so the last one
// reads as a settle rather than a metronome.
function flopLengths(count: number): number[] {
  if (count <= 0) return [];
  const weights = Array.from({ length: count }, (_, i) => count - i);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const budget = count * DICE_PLAN_FLOP_MS;
  let spent = 0;
  return weights.map((weight, i) => {
    const last = i === weights.length - 1;
    const ms = last ? budget - spent : Math.round((budget * weight) / totalWeight);
    spent += ms;
    return ms;
  });
}

// One authoritative plan for one roll. The kind is decided by the seat flag alone:
// every human roll (PvP, hotseat or the human in PvE) uses the 3100 ms shape, and a
// bot seat uses the shorter watched shape. The face is drawn elsewhere, from the
// engine's game RNG; this function only reads the separate visual RNG, so it cannot
// move a die value, a legal move or a turn.
export function buildRollPlan(id: string, kind: RollKind, rng: Rng): RollPlan {
  const pveBot = kind === 'pveBot';
  const totalMs = pveBot ? DICE_PLAN_PVE_BOT_TOTAL_MS : DICE_PLAN_HUMAN_TOTAL_MS;
  const max = pveBot ? DICE_PLAN_PVE_BOT_MAX_FLOPS : DICE_PLAN_HUMAN_MAX_FLOPS;
  const count = randInt(rng, 0, max);
  const dir = rng() < 0.5 ? -1 : 1;
  const lengths = flopLengths(count);
  const flopTotal = lengths.reduce((sum, ms) => sum + ms, 0);
  const flops: RollFlops = { count, max, dir, lengths };

  return {
    id,
    version: DICE_PLAN_VERSION,
    kind,
    // Explicit, and the only total a client or the bot scheduler may trust.
    totalMs,
    // Carved out of the spin: drawing a flop changes the spin, never the landing.
    spinMs: totalMs - DICE_ACCEL_MS - DICE_SLOWDOWN_MS - flopTotal,
    accelMs: DICE_ACCEL_MS,
    slowdownMs: DICE_SLOWDOWN_MS,
    acuteMs: DICE_ACUTE_MS,
    acuteSlowdownMs: DICE_ACUTE_SLOWDOWN_MS,
    spinTurns: pveBot ? DICE_PLAN_PVE_BOT_SPIN_TURNS : DICE_PLAN_HUMAN_SPIN_TURNS,
    flops,
  };
}
