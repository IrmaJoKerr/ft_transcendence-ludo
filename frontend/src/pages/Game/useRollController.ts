import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { DICE_SPIN_MAX_MS, DICE_SPIN_MIN_MS } from '../../__shared__/timing.constants';
import {
  DICE_BRAKE_ARM_MS,
  diceLandAt,
  diceRollMs,
  diceTapClosesAt,
} from '../../game/timing';
import type { GameViewState } from '../../game/reducer';
import type { connectSocket } from '../../socket';
import { retroAudio } from '../../utils/audio';

type GameSocket = ReturnType<typeof connectSocket> | null;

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
  // did not start, keeping opponent and bot dice un-tap-able.
  const rollStartRef = useRef<number | null>(null);
  const rollBrakeAtRef = useRef<number | null>(null);
  const rollLandAtRef = useRef<number | null>(null);
  const rollLandTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rollAnswerGuardRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rollLandFnRef = useRef<(() => void) | null>(null);
  const rollValueRef = useRef<number | null>(null);
  // The spin this roll drew, at `beginRoll` and once (38.E). The die's acts and the tap
  // window both read it, so a tap can never be judged against a length the die is not
  // playing; a roll this device only watches uses the ceiling instead (38.8).
  const rollSpinMsRef = useRef(DICE_SPIN_MAX_MS);
  // The instant this device caught the die, null until a tap lands and for a roll
  // nobody tapped. `Die` branches its acts on it: ACUTE and its three-quarter slowdown
  // in place of SLOWDOWN (38.2).
  const [dieTapAt, setDieTapAt] = useState<number | null>(null);
  // The face the roll will land on, known the moment the frame arrives and before the
  // reducer takes it: FLOP has to settle on the engine's face, and the reducer still waits
  // for the landing so the movable pieces do not light up mid-spin.
  const [rollFace, setRollFace] = useState<number | null>(null);
  // The Space listener is bound once for the page and would otherwise capture a stale
  // `tapDie`; this ref always points at the newest closure (assigned next to its
  // definition, the same way `viewRef` is).
  const tapDieRef = useRef<() => void>(() => {});

  // Clear the timers of the roll in flight. The landing and the "the server never
  // answered" guard never need to run together, so one helper covers both.
  const clearRollTimers = () => {
    if (rollLandTimerRef.current != null) clearTimeout(rollLandTimerRef.current);
    if (rollAnswerGuardRef.current != null) clearTimeout(rollAnswerGuardRef.current);
    rollLandTimerRef.current = null;
    rollAnswerGuardRef.current = null;
  };

  // Put the die back at rest and forget the roll. The landing, a refusal and a
  // dropped socket all end here, so no path leaves a die spinning forever.
  const resetRoll = () => {
    clearRollTimers();
    rollStartRef.current = null;
    rollBrakeAtRef.current = null;
    rollLandAtRef.current = null;
    rollLandFnRef.current = null;
    rollValueRef.current = null;
    rollSpinMsRef.current = DICE_SPIN_MAX_MS;
    isRollingRef.current = false;
    remoteRollRef.current = false;
    setIsRolling(false);
    setDieTapAt(null);
    // The die now rests on the face the reducer is being handed in the same batch, so the
    // landing swaps two equal values and nothing moves.
    setRollFace(null);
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
    rollStartRef.current = start;
    rollBrakeAtRef.current = null;
    rollLandAtRef.current = null;
    rollLandFnRef.current = null;
    rollValueRef.current = null;
    // The spin is drawn ONCE, here, so the die's acts, the tap window and this roll's own
    // ceiling are one number (38.E).
    rollSpinMsRef.current =
      DICE_SPIN_MIN_MS + Math.round(Math.random() * (DICE_SPIN_MAX_MS - DICE_SPIN_MIN_MS));
    remoteRollRef.current = false;
    isRollingRef.current = true;
    setIsRolling(true);
    setDieTapAt(null);
    retroAudio.playUiBeep(980, 0.08, 'sawtooth');
    socketRef.current?.emit('roll_dice');
    // No answer: give the die back rather than leave it spinning forever. The guard is
    // this roll's own length plus the arming slack, never a flat number that would cut the
    // acute act of a caught roll (38.G).
    rollAnswerGuardRef.current = setTimeout(
      () => {
        rollAnswerGuardRef.current = null;
        if (isRollingRef.current) resetRoll();
      },
      diceRollMs(rollSpinMsRef.current) + DICE_BRAKE_ARM_MS,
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
  const armRemoteLandGuard = () => {
    if (rollAnswerGuardRef.current != null) clearTimeout(rollAnswerGuardRef.current);
    rollAnswerGuardRef.current = setTimeout(
      () => {
        rollAnswerGuardRef.current = null;
        if (remoteRollRef.current) resetRoll();
      },
      diceRollMs(DICE_SPIN_MAX_MS) + DICE_BRAKE_ARM_MS,
    );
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
    const now = performance.now();
    if (now - start < DICE_BRAKE_ARM_MS) return;
    if (now >= diceTapClosesAt(start, rollSpinMsRef.current)) return;
    rollBrakeAtRef.current = now;
    setDieTapAt(now);
    // The room plays the same branch. Cosmetic, so the frame carries the seat and nothing
    // else: it can never move a face or a landing, and a client that receives it after its
    // own flop has begun simply does not see the branch (38.7).
    socketRef.current?.emit('dice_tapped');
    // The answer is still in flight: its handler completes the schedule, since only it
    // knows when the face arrived.
    if (rollValueRef.current == null) return;
    scheduleLand(diceLandAt(start, rollSpinMsRef.current, now, now));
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
    rollBrakeAtRef,
    rollLandAtRef,
    rollLandFnRef,
    rollValueRef,
    rollSpinMsRef,
    dieTapAt,
    setDieTapAt,
    rollFace,
    setRollFace,
    beginRoll,
    resetRoll,
    scheduleLand,
    armRemoteLandGuard,
    tapDie,
    clearRollTimers,
    setIsRolling,
  };
}

