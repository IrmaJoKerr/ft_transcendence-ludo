import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { DICE_ACCEL_MS } from '../../__shared__/timing.constants';
import { isRollPlan, type RollPlan } from '../../__shared__/roll.types';
import {
  DICE_BRAKE_ARM_MS,
  diceAcceptedTap,
  diceLandAt,
  diceRollMs,
  diceTapClosesAt,
  fallbackRollPlan,
} from '../../game/timing';
import type { GameViewState } from '../../game/reducer';
import type { connectSocket } from '../../socket';
import { retroAudio } from '../../utils/audio';

type GameSocket = ReturnType<typeof connectSocket> | null;
type DiceTapEvent = { rollId?: unknown; elapsedMs?: unknown; flops?: unknown };

export function useRollController({
  canRollRef,
  flashCardGuardUntilRef,
  isMovingPieceRef,
  pendingMoveRef,
  socketRef,
  viewRef,
}: {
  canRollRef: { current: boolean };
  flashCardGuardUntilRef: { current: number };
  isMovingPieceRef: { current: boolean };
  pendingMoveRef: { current: boolean };
  socketRef: RefObject<GameSocket>;
  viewRef: RefObject<GameViewState>;
}) {
  const [isRolling, setIsRolling] = useState(false);
  const isRollingRef = useRef(false);
  // True while ANY die is in the air, including an opponent's or a bot's. `isRollingRef`
  // stays this device's ownership flag (the `piece_moved` roll wait and the catch handler
  // depend on that meaning); this second ref is only the tap gate, so a tap inside the
  // same render that received a remote `dice_rolled` cannot read the die as at rest.
  const remoteRollRef = useRef(false);
  // One roll's clock, in refs: the tap window opens at the tap and closes when SPIN ends, so
  // no tap is judged against a stale render. `rollStartRef` stays null for a roll this device
  // did not start, keeping opponent and bot dice un-tap-able. `rollBeganAtRef` is the common
  // clock both kinds use (the click, or the frame's arrival for a watched roll).
  const rollStartRef = useRef<number | null>(null);
  const rollBeganAtRef = useRef<number | null>(null);
  const rollBrakeAtRef = useRef<number | null>(null);
  const rollLandAtRef = useRef<number | null>(null);
  const rollLandTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rollAnswerGuardRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rollLandFnRef = useRef<(() => void) | null>(null);
  const rollValueRef = useRef<number | null>(null);
  // The plan this roll is playing: `candidate` is the newest plan the frame brought,
  // `committed` is the one frozen at the ACCEL boundary and the only one taps and landings
  // may read. A late plan changes neither.
  const rollPlanRef = useRef<RollPlan | null>(null);
  const committedPlanRef = useRef<RollPlan | null>(null);
  const rollPlanCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rollIdRef = useRef<string | null>(null);
  const tapFlopsRef = useRef<number | null>(null);
  // A tap taken before the server's plan named the roll waits here, then is broadcast with
  // the real `rollId` the moment the echo arrives. The local branch has already played.
  const rollHasServerPlanRef = useRef(false);
  const pendingTapRef = useRef<{ elapsedMs: number; flops: number } | null>(null);
  // The plan as React sees it. `Die` reads it through a ref and commits at the boundary;
  // this state is what makes an early frame render before that boundary.
  const [rollPlan, setRollPlan] = useState<RollPlan | null>(null);
  // The instant this device caught the die, null until a tap lands and for a roll
  // nobody tapped. `Die` branches its acts on it: ACUTE and its three-quarter slowdown
  // in place of SLOWDOWN (38.2).
  const [dieTapAt, setDieTapAt] = useState<number | null>(null);
  // The roller's accepted ABSOLUTE flop count, broadcast with the tap. A watcher applies
  // it verbatim instead of recomputing against its own later clock.
  const [dieTapFlops, setDieTapFlops] = useState<number | null>(null);
  // The face the roll will land on, known the moment the frame arrives and before the
  // reducer takes it: FLOP has to settle on the engine's face, and the reducer still waits
  // for the landing so the movable pieces do not light up mid-spin.
  const [rollFace, setRollFace] = useState<number | null>(null);
  // The Space listener is bound once for the page and would otherwise capture a stale
  // `tapDie`; this ref always points at the newest closure (assigned next to its
  // definition, the same way `viewRef` is).
  const tapDieRef = useRef<() => void>(() => {});

  // Clear the timers of the roll in flight. The landing, the "the server never
  // answered" guard and the plan's boundary commit never need to run together, so one
  // helper covers all three.
  const clearRollTimers = () => {
    if (rollLandTimerRef.current != null) clearTimeout(rollLandTimerRef.current);
    if (rollAnswerGuardRef.current != null) clearTimeout(rollAnswerGuardRef.current);
    if (rollPlanCommitTimerRef.current != null) clearTimeout(rollPlanCommitTimerRef.current);
    rollLandTimerRef.current = null;
    rollAnswerGuardRef.current = null;
    rollPlanCommitTimerRef.current = null;
  };

  // Put the die back at rest and forget the roll. The landing, a refusal and a
  // dropped socket all end here, so no path leaves a die spinning forever.
  const resetRoll = () => {
    clearRollTimers();
    rollStartRef.current = null;
    rollBeganAtRef.current = null;
    rollBrakeAtRef.current = null;
    rollLandAtRef.current = null;
    rollLandFnRef.current = null;
    rollValueRef.current = null;
    rollPlanRef.current = null;
    committedPlanRef.current = null;
    rollIdRef.current = null;
    tapFlopsRef.current = null;
    rollHasServerPlanRef.current = false;
    pendingTapRef.current = null;
    isRollingRef.current = false;
    remoteRollRef.current = false;
    setIsRolling(false);
    setDieTapAt(null);
    setDieTapFlops(null);
    setRollPlan(null);
    // The die now rests on the face the reducer is being handed in the same batch, so the
    // landing swaps two equal values and nothing moves.
    setRollFace(null);
  };

  // Freeze the plan at the ACCEL boundary. Before it, a frame replaces the candidate;
  // after it, the committed plan is the only one a tap or landing may read.
  const commitPlanAtBoundary = (fallback: RollPlan) => {
    rollPlanCommitTimerRef.current = setTimeout(() => {
      rollPlanCommitTimerRef.current = null;
      committedPlanRef.current = rollPlanRef.current ?? fallback;
    }, DICE_ACCEL_MS);
  };

  // Start a roll this device owns. The clock starts at the tap, not at the server's
  // answer, so the acts and the tap window are the same length whatever the round trip is.
  const beginRoll = () => {
    if (
      !canRollRef.current ||
      isRolling ||
      isRollingRef.current ||
      remoteRollRef.current ||
      isMovingPieceRef.current ||
      pendingMoveRef.current ||
      performance.now() < flashCardGuardUntilRef.current
    )
      return;
    // A landing still pending is a `dice_rolled` this page has not dispatched yet — the
    // timer is all that is left of it — so it is flushed before the timers below clear it,
    // or the face and the moves it lit would be dropped on the floor (38.F).
    const pendingLand = rollLandFnRef.current;
    clearRollTimers();
    pendingLand?.();
    const start = performance.now();
    // The fallback is a full plan, not a provisional spin: same 3100 ms human shape with
    // zero flops. A server plan that misses the ACCEL boundary may change the spin and
    // flop count but never the landing instant.
    const fallback = fallbackRollPlan(`local-${Math.round(start)}`);
    rollStartRef.current = start;
    rollBeganAtRef.current = start;
    rollBrakeAtRef.current = null;
    rollLandAtRef.current = null;
    rollLandFnRef.current = null;
    rollValueRef.current = null;
    rollPlanRef.current = fallback;
    committedPlanRef.current = fallback;
    rollIdRef.current = fallback.id;
    tapFlopsRef.current = null;
    rollHasServerPlanRef.current = false;
    pendingTapRef.current = null;
    setRollPlan(fallback);
    remoteRollRef.current = false;
    isRollingRef.current = true;
    setIsRolling(true);
    setDieTapAt(null);
    setDieTapFlops(null);
    commitPlanAtBoundary(fallback);
    retroAudio.playUiBeep(980, 0.08, 'sawtooth');
    socketRef.current?.emit('roll_dice');
    // No answer: give the die back rather than leave it spinning forever. The guard is
    // the fallback's own length plus the arming slack.
    rollAnswerGuardRef.current = setTimeout(
      () => {
        rollAnswerGuardRef.current = null;
        if (isRollingRef.current) resetRoll();
      },
      diceRollMs(fallback) + DICE_BRAKE_ARM_MS,
    );
  };

  // Schedule the landing. `rollLandAtRef` is what the move animation reads, so a
  // braked roll does not make the piece wait for time the roll no longer has.
  const scheduleLand = (landAt: number) => {
    if (rollLandTimerRef.current != null) clearTimeout(rollLandTimerRef.current);
    rollLandAtRef.current = landAt;
    rollLandTimerRef.current = setTimeout(
      () => {
        rollLandTimerRef.current = null;
        const land = rollLandFnRef.current;
        rollLandFnRef.current = null;
        land?.();
      },
      Math.max(0, landAt - performance.now()),
    );
  };

  // The remote die's equivalent of the local no-answer guard. A landing timer that is
  // ever lost must not leave `isRolling` (and therefore the turn pill and ROLL) up.
  const armRemoteLandGuard = (plan: RollPlan) => {
    if (rollAnswerGuardRef.current != null) clearTimeout(rollAnswerGuardRef.current);
    rollAnswerGuardRef.current = setTimeout(
      () => {
        rollAnswerGuardRef.current = null;
        if (remoteRollRef.current) resetRoll();
      },
      diceRollMs(plan) + DICE_BRAKE_ARM_MS,
    );
  };

  // Start a watched roll. The frame carries the plan, so there is no boundary wait: the
  // watcher's clock begins at the frame's arrival and its landing is the plan's exact total.
  const beginRemoteRoll = (plan: RollPlan, value: number, arrivedAt: number) => {
    clearRollTimers();
    rollStartRef.current = null;
    rollBeganAtRef.current = arrivedAt;
    rollBrakeAtRef.current = null;
    rollLandAtRef.current = null;
    rollValueRef.current = value;
    rollPlanRef.current = plan;
    committedPlanRef.current = plan;
    rollIdRef.current = plan.id;
    tapFlopsRef.current = null;
    rollHasServerPlanRef.current = true;
    pendingTapRef.current = null;
    setRollPlan(plan);
    remoteRollRef.current = true;
    isRollingRef.current = true;
    setIsRolling(true);
    setDieTapAt(null);
    setDieTapFlops(null);
    scheduleLand(arrivedAt + diceRollMs(plan));
    armRemoteLandGuard(plan);
  };

  // Adopt the echo of this device's own roll. The plan may still be early enough for the
  // boundary commit; when it is not, the committed fallback keeps its landing instant.
  const adoptLocalRoll = (
    plan: RollPlan | null,
    value: number,
    arrivedAt: number,
  ): void => {
    const start = rollStartRef.current;
    if (start == null) return;
    if (plan && isRollPlan(plan)) {
      rollPlanRef.current = plan;
      rollIdRef.current = plan.id;
      rollHasServerPlanRef.current = true;
      setRollPlan(plan);
      const pendingTap = pendingTapRef.current;
      if (pendingTap) {
        pendingTapRef.current = null;
        socketRef.current?.emit('dice_tapped', { rollId: plan.id, ...pendingTap });
      }
    }
    rollValueRef.current = value;
    const committed = committedPlanRef.current ?? rollPlanRef.current ?? fallbackRollPlan();
    scheduleLand(
      diceLandAt(
        start,
        committed,
        arrivedAt,
        rollBrakeAtRef.current,
        tapFlopsRef.current,
      ),
    );
  };

  // Apply the roller's broadcast decision on a watched die. The branch is the roller's
  // absolute count; this device only proves the tap belongs to this roll and arrived
  // before its own tail started.
  const applyRemoteTap = (event: DiceTapEvent): void => {
    if (!remoteRollRef.current || rollStartRef.current != null) return;
    const plan = committedPlanRef.current ?? rollPlanRef.current;
    const beganAt = rollBeganAtRef.current;
    if (!plan || beganAt == null) return;
    if (event.rollId !== rollIdRef.current) return;
    const flops = Number(event.flops);
    if (!Number.isInteger(flops) || flops < 0 || flops > plan.flops.max) return;
    const elapsedMs = Number(event.elapsedMs);
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return;
    const now = performance.now();
    // The roller's own clock is the branch's instant: a watcher that started a few ms
    // later still cuts its spin at the roller's elapsed point and lands at tap + tail.
    const tapAt = beganAt + elapsedMs;
    if (tapAt >= diceTapClosesAt(beganAt, plan)) return;
    // Once this watcher's tail has begun, the branch cannot be played cleanly: ignore it
    // rather than snap the cube or stretch the landing.
    if (now >= diceTapClosesAt(beganAt, plan)) return;
    rollBrakeAtRef.current = tapAt;
    tapFlopsRef.current = flops;
    setDieTapAt(tapAt);
    setDieTapFlops(flops);
    if (rollValueRef.current != null) {
      scheduleLand(diceLandAt(beganAt, plan, Math.max(now, tapAt), tapAt, flops));
    }
  };

  // The die's one handler, three states: at rest it starts a roll, a spinning roll THIS device
  // started catches the die once the acts are armed, anything else is ignored (another seat's roll,
  // a tap inside the arming window, a roll already caught).
  const tapDie = () => {
    if (!isRollingRef.current && !remoteRollRef.current) {
      beginRoll();
      return;
    }
    const start = rollStartRef.current;
    if (start == null || rollBrakeAtRef.current != null) return;
    const plan = committedPlanRef.current ?? rollPlanRef.current ?? fallbackRollPlan();
    const now = performance.now();
    if (now - start < DICE_BRAKE_ARM_MS) return;
    const accepted = diceAcceptedTap(plan, now - start);
    if (!accepted) return;
    rollBrakeAtRef.current = now;
    tapFlopsRef.current = accepted.flops;
    setDieTapAt(now);
    setDieTapFlops(accepted.flops);
    // The room plays the same branch. The payload names the roll and the absolute count
    // the fit rule accepted; a watcher applies it rather than recomputing against its own
    // later clock. Cosmetic, so it can never move a face, a landing or a turn. If the echo
    // has not named the roll yet, the payload waits for it.
    const payload = {
      rollId: rollIdRef.current ?? plan.id,
      elapsedMs: Math.round(now - start),
      flops: accepted.flops,
    };
    if (rollHasServerPlanRef.current) socketRef.current?.emit('dice_tapped', payload);
    else pendingTapRef.current = { elapsedMs: payload.elapsedMs, flops: payload.flops };
    // The answer is still in flight: its handler completes the schedule, since only it
    // knows when the face arrived.
    if (rollValueRef.current == null) return;
    scheduleLand(diceLandAt(start, plan, now, now, accepted.flops));
  };
  // Assigned every render, so the Space listener bound once for the page always calls
  // the newest closure (the same pattern as `viewRef`).
  // eslint-disable-next-line react-hooks/refs -- the one-shot Space listener reads this ref
  tapDieRef.current = tapDie;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable))
        return;
      if (viewRef.current.status !== 'active') return;
      // Prevent the page scroll and the browser's synthesized Space click on every
      // handled press, even when `tapDie`'s own gate refuses it.
      e.preventDefault();
      if (e.repeat) return;
      // Through the ref: the listener is bound once for the page, so it would hold a
      // stale `canRoll` if it called `tapDie` directly.
      tapDieRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewRef]);

  return {
    isRolling,
    isRollingRef,
    remoteRollRef,
    rollStartRef,
    rollBeganAtRef,
    rollBrakeAtRef,
    rollLandAtRef,
    rollLandFnRef,
    rollValueRef,
    rollPlan,
    rollPlanRef,
    committedPlanRef,
    rollIdRef,
    dieTapAt,
    dieTapFlops,
    setDieTapAt,
    rollFace,
    setRollFace,
    beginRoll,
    beginRemoteRoll,
    adoptLocalRoll,
    applyRemoteTap,
    resetRoll,
    scheduleLand,
    armRemoteLandGuard,
    tapDie,
    clearRollTimers,
    setIsRolling,
  };
}

