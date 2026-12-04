// Presentation delays only. The engine-shared acts and totals live in
// `common/src/timing.constants.ts`; the server sends deadlines, so a wrong local
// number cannot move a game.
import {
  CLASH_BREACH_RESULT_MS,
  CLASH_RESULT_MS,
  CLASH_TEXT_ONLY_MS,
  CLASH_WALL_RESULT_MS,
  DICE_ACCEL_MS,
  DICE_ACUTE_MS,
  DICE_ACUTE_SLOWDOWN_MS,
  DICE_PLAN_FLOP_MS,
  DICE_PLAN_HUMAN_MAX_FLOPS,
  DICE_PLAN_HUMAN_SPIN_TURNS,
  DICE_PLAN_HUMAN_TOTAL_MS,
  DICE_PLAN_VERSION,
  DICE_SLOWDOWN_MS,
  GOAL_CARD_TOTAL_MS,
  GOAL_FX_MS,
} from '../__shared__/timing.constants';
import type { RollPlan } from '../__shared__/roll.types';
import type { ClashResult } from './reducer';
import type { PlayerColor } from './types';

export const CLASH_FIGHT_FLASH_MS = 700; // "FIGHT!" flash at press start
export const CLASH_UI_TICK_MS = 250; // overlay re-render cadence
export const TOUCH_FLASH_MS = 120; // touch pad pressed state
// Key-shift presentation, all measured off the engine's absolute switch stamps, so a switch lands
// when the SERVER switches and never when a 250 ms tick happens to fire.
export const CLASH_SWITCH_WARN_MS = 400; // warning leads its switch by this much
export const CLASH_SWITCH_WARN_HOLD_MS = 300; // and lingers this long after it
export const CLASH_SWITCH_FLIP_MS = 110; // half a flip: edge-on exactly at the switch
export const CLASH_SWITCH_PAD_STAGGER_MS = 40; // per-circle landing delay

// `DICE_ACCEL_MS` is the gate: the throw owns the die until it is up on its corner, so a
// tap inside it is a double tap, not a catch. A catch the die cannot play must not shorten
// the landing, or the panel would land on a face the cube is still turning towards.
export const DICE_BRAKE_ARM_MS = DICE_ACCEL_MS; // a tap younger than this is a double tap, not a catch
export const RESULTS_MODAL_DELAY_MS = 900; // beat after the last move before the modal
export const PENDING_MOVE_GUARD_MS = 3000; // safety net for a move that never answers

// The result card a `clash_result` frame draws, and how long it lasts (25.8, 32.4).
export function clashCardMs(
  result: ClashResult | null,
  attacker: PlayerColor | undefined,
  animations: boolean,
): number {
  if (!animations) return CLASH_TEXT_ONLY_MS;
  // No stack, no beat: the pair's card is untouched by this pass, whatever the outcome.
  if ((result?.totalRounds ?? 1) <= 1) return CLASH_RESULT_MS;
  const attackerWon = !!result && result.winner === (result.attacker ?? attacker);
  // The frame reports the ledger AFTER the round, so an empty one on a wall is the last
  // defender gone; a mid-chain round names the rest of the stack and is not a breach.
  const lastDefender = (result?.remainingDefenderIds?.length ?? 0) === 0;
  return attackerWon && lastDefender ? CLASH_BREACH_RESULT_MS : CLASH_WALL_RESULT_MS;
}

export const CAPTURE_FX_MS = 600; // the capture burst's own length (its keyframes read it)
export const CAPTURE_FX_CARD_OPACITY = 0.7; // the burst as it reads over the clash card
export const CAPTURE_FX_AFTER_CARD_MS = 50; // beat between the card leaving and the real burst
// Slack past a move's walk plus its settle before the presentation flags are forced
// down. Nothing should ever reach it; it is the backstop that keeps a missed frame or a
// lost timer from gating ROLL until a reload.
export const MOVE_FX_WATCHDOG_MS = 2000;

export const GOAL_BURST_MS = 700; // the starburst's own length (its keyframes read it)

// The goal celebration a seat watches after the walk, and how long it lasts (32.5).
export function goalCelebrationMs(animations: boolean): number {
  return animations ? GOAL_CARD_TOTAL_MS : GOAL_FX_MS;
}

// The die's acts whose lengths are the client's alone. A roll's actual tail is resolved
// into its plan; the tap fit uses the plan's own acute acts.

// The fallback every local click owns until the server echo arrives. It is the same
// human total, with no provisional flops, so a late plan can change the spin and flop
// count but never the instant the roll lands.
export function fallbackRollPlan(id = 'local-fallback'): RollPlan {
  return {
    id,
    version: DICE_PLAN_VERSION,
    kind: 'human',
    totalMs: DICE_PLAN_HUMAN_TOTAL_MS,
    accelMs: DICE_ACCEL_MS,
    // 3100 - 320 - 560 = 2220: zero flops carved out of the spin.
    spinMs: DICE_PLAN_HUMAN_TOTAL_MS - DICE_ACCEL_MS - DICE_SLOWDOWN_MS,
    slowdownMs: DICE_SLOWDOWN_MS,
    acuteMs: DICE_ACUTE_MS,
    acuteSlowdownMs: DICE_ACUTE_SLOWDOWN_MS,
    spinTurns: DICE_PLAN_HUMAN_SPIN_TURNS,
    flops: { count: 0, max: DICE_PLAN_HUMAN_MAX_FLOPS, dir: 1, lengths: [] },
  };
}

// How long one roll runs from its start. The plan carries the total explicitly; this
// is the one accessor so no call site recomputes it from acts.
export const diceRollMs = (plan: RollPlan): number => plan.totalMs;

// The last instant a tap still has an act to play: the end of SPIN, not the ceiling.
export const diceTapClosesAt = (start: number, plan: RollPlan): number =>
  start + plan.accelMs + plan.spinMs;

// The tap tail after the fit rule: acute, its slowdown, then one 200 ms flop per
// accepted flop. Used by both the landing schedule and the emitted decision.
export const diceTapTailMs = (plan: RollPlan, flops: number): number =>
  plan.acuteMs + plan.acuteSlowdownMs + DICE_PLAN_FLOP_MS * flops;

// The recommended late-tap fit rule. A tap requests +1, clamped to the plan's max,
// only when that full acute tail still fits before the natural landing; otherwise it
// takes the base count when that fits; otherwise it is ignored. A late base-0 tap
// therefore drops the +1 and still plays acute with no flop.
export function diceAcceptedTap(
  plan: RollPlan,
  elapsedMs: number,
): { flops: number; tailMs: number } | null {
  if (elapsedMs < plan.accelMs) return null;
  if (elapsedMs >= plan.accelMs + plan.spinMs) return null;
  const naturalEnd = plan.totalMs;
  const clicked = Math.min(plan.flops.max, plan.flops.count + 1);
  const clickedTail = diceTapTailMs(plan, clicked);
  if (elapsedMs + clickedTail <= naturalEnd) return { flops: clicked, tailMs: clickedTail };
  const baseTail = diceTapTailMs(plan, plan.flops.count);
  if (elapsedMs + baseTail <= naturalEnd) {
    return { flops: plan.flops.count, tailMs: baseTail };
  }
  return null;
}

// When a roll in flight lands. `start` is the roll's start, `plan` the committed plan,
// `valueAt` the moment the engine's face arrived and `brakeAt` the accepted tap (null
// when nothing was caught). A tap does not extend the natural total: the fit rule has
// already kept `brakeAt + tail` at or before it.
export const diceLandAt = (
  start: number,
  plan: RollPlan,
  valueAt: number,
  brakeAt: number | null,
  tappedFlops: number | null = null,
): number => {
  const naturalEnd = start + diceRollMs(plan);
  const landAt =
    brakeAt === null
      ? naturalEnd
      : brakeAt + diceTapTailMs(plan, tappedFlops ?? plan.flops.count);
  return Math.max(valueAt, landAt);
};
