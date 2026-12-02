import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import type { GameViewState } from '../../game/reducer';
import type { LogEntry, PlayerColor } from '../../game/types';
import { CAPTURE_FX_AFTER_CARD_MS, CAPTURE_FX_MS } from '../../game/timing';
import { localizedBotName, localizedColor } from '../../utils/botName';
import { retroAudio } from '../../utils/audio';

const TURN_SWAP_NOTICE_MS = 1500;

export function useGameFx({
  view,
  isRolling,
  t,
  localNames,
}: {
  view: GameViewState;
  isRolling: boolean;
  t: TFunction;
  localNames: Partial<Record<PlayerColor, string>>;
}) {
  const [moveLogs, setMoveLogs] = useState<LogEntry[]>([]);
  const moveLogContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (moveLogContainerRef.current) {
      moveLogContainerRef.current.scrollTop = 0;
    }
  }, [moveLogs.length]);

  const [displayedTurn, setDisplayedTurn] = useState<PlayerColor>(view.myColor);
  const [turnSwapNotice, setTurnSwapNotice] = useState<string | null>(null);
  // The swap notice's clear timer, held in a ref rather than in its effect's cleanup: that effect
  // also re-runs for a roster or locale update, and a cleanup on the path that changes no turn would
  // cancel the clear without rescheduling it, leaving the notice up until the next swap.
  const turnSwapNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevTurnRef = useRef<PlayerColor | null>(null);
  useEffect(() => {
    return () => {
      if (turnSwapNoticeTimerRef.current) clearTimeout(turnSwapNoticeTimerRef.current);
    };
  }, []);

  // Box-by-box move animation: while set, Board renders this piece at `step`
  // instead of its real (already-updated) logical position. See the piece_moved
  // handler below, which steps through the server's `path`.
  const [animatingPiece, setAnimatingPiece] = useState<{ pieceId: string; step: number } | null>(
    null,
  );
  const animTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isMovingPiece, setIsMovingPiece] = useState(false);

  // Capture burst FX: a short ring + sparks on the landing square when a piece
  // is captured. Set at the end of the mover's walk and cleared after the burst
  // plays out, so it is visual only and never touches game state.
  const [captureFx, setCaptureFx] = useState<{ color: string; to: number } | null>(null);
  // A clash capture lands behind the result card, so the card gets a dim copy of the
  // burst at the cell (viewport coordinates, measured when the move landed) while the
  // board's real copy waits for the card to go. Alive exactly as long as the card.
  const [cardCaptureFx, setCardCaptureFx] = useState<{
    color: string;
    x: number;
    y: number;
  } | null>(null);
  // The opt-in capture flash card (25.6): a non-clash capture, when the room rule is on, paints the
  // capture gesture top-centre over the board.
  const [flashCard, setFlashCard] = useState<{
    id: number;
    attacker: PlayerColor;
    defender: PlayerColor;
  } | null>(null);
  const flashCardSeq = useRef(0);
  // The goal celebration: a burst on the last step's cell, then one overlay for
  // `goalCelebrationMs` - confetti with effects off, the ramp card with them on. `count` is
  // pieces home after the move, `id` forces a remount, and the end is dated when queued.
  const [goalFx, setGoalFx] = useState<{
    id: number;
    color: PlayerColor;
    x: number;
    y: number;
    count: number;
  } | null>(null);
  const goalFxSeq = useRef(0);
  const goalFxEndsAtRef = useRef<number | null>(null);
  const goalFxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureFxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The move's own settle timer. It MUST be separate from `captureFxTimerRef`: the
  // clash-card handoff below replaces the burst timer, and when both lived in one ref
  // that replacement cancelled the only callback that lowered `isMovingPiece`, leaving
  // the turn pill and ROLL gated forever after a capture card.
  const moveSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The board burst a clash card is holding back: set when the settling move lands,
  // fired `CAPTURE_FX_AFTER_CARD_MS` after the card goes (see the `view.clash` effect).
  const pendingCardBurstRef = useRef<{ color: string; to: number } | null>(null);

  // Only update displayedTurn when the player is actually allowed to roll the dice
  // (i.e. not while piece is stepping, capture animation is running, or dice is rolling)
  useEffect(() => {
    if (!isMovingPiece && !animatingPiece && !captureFx && !isRolling) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the turn display waits for the move and roll animations
      setDisplayedTurn(view.currentTurn);
    }
  }, [view.currentTurn, isMovingPiece, animatingPiece, captureFx, isRolling]);

  const effectiveTurn = displayedTurn;

  useEffect(() => {
    if (view.status === 'waiting') return;
    if (prevTurnRef.current && prevTurnRef.current !== effectiveTurn) {
      const nextTurnPlayer = view.players.find((p) => p.color === effectiveTurn);
      const translatedColor = localizedColor(t, effectiveTurn).toUpperCase();
      const nextName =
        (localNames[effectiveTurn] ?? '').toUpperCase() ||
        localizedBotName(t, nextTurnPlayer?.displayName).toUpperCase() ||
        localizedBotName(t, nextTurnPlayer?.username).toUpperCase() ||
        translatedColor;

      retroAudio.playUiBeep(640, 0.08, 'sine');
      setTurnSwapNotice(t('game.turnSwapNotice', { name: nextName, color: translatedColor }));
      // Restarted, not merely scheduled: a bot can hand the turn on inside the window, and
      // the second swap's line is the one worth reading. `TURN_SWAP_NOTICE_MS` (not 700) is
      // the dwell — the line is 60 characters at 0.82rem and was leaving mid-sentence.
      if (turnSwapNoticeTimerRef.current) clearTimeout(turnSwapNoticeTimerRef.current);
      turnSwapNoticeTimerRef.current = setTimeout(() => {
        turnSwapNoticeTimerRef.current = null;
        setTurnSwapNotice(null);
      }, TURN_SWAP_NOTICE_MS);

      prevTurnRef.current = effectiveTurn;
      return;
    }
    prevTurnRef.current = effectiveTurn;
  }, [effectiveTurn, view.status, view.players, localNames, t]);

  // The clash result card is an engine-timed freeze: resultCardUntil is on the engine
  // clock, and the last serverOffset is kept in a ref because the overlay can clear
  // clash first. The layout effect resyncs before paint and re-enables the tap.
  const [resultCardOpen, setResultCardOpen] = useState(() => {
    const until = view.resultCardUntil;
    return until != null && until > Date.now();
  });
  const resultCardOffsetRef = useRef(view.clash?.serverOffset ?? 0);
  useLayoutEffect(() => {
    const offset = view.clash?.serverOffset;
    if (offset != null) resultCardOffsetRef.current = offset;
    const until = view.resultCardUntil;
    const remaining = until == null ? 0 : until - (Date.now() + resultCardOffsetRef.current);
    setResultCardOpen(remaining > 0);
    if (remaining <= 0) return;
    const timer = setTimeout(() => setResultCardOpen(false), remaining);
    return () => clearTimeout(timer);
  }, [view.resultCardUntil, view.clash?.serverOffset]);

  // The room's own closing clock (R14/R20): the engine publishes `closesAt` while a waiting PvP room
  // sits below quorum, and this only counts down to that number. Bots never get impatient and a
  // started game's clock is the seat's reconnect window, so no other room has one.
  const [roomClock, setRoomClock] = useState(() => Date.now());
  useEffect(() => {
    if (view.closesAt == null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the countdown baseline before the interval starts
    setRoomClock(Date.now());
    const id = setInterval(() => setRoomClock(Date.now()), 1000);
    return () => clearInterval(id);
  }, [view.closesAt]);
  const roomClosesInS =
    view.closesAt == null ? null : Math.max(0, Math.ceil((view.closesAt - roomClock) / 1000));
  const roomClosesLabel =
    roomClosesInS == null
      ? null
      : `${Math.floor(roomClosesInS / 60)}:${String(roomClosesInS % 60).padStart(2, '0')}`;

  // The clash card owns the capture burst. While it is up the card wears a dim copy (rendered with
  // it, below), and the moment the card goes the board gets the real one: CAPTURE_FX_AFTER_CARD_MS
  // later, so the two never share a frame.
  useEffect(() => {
    if (view.clash) return;
    const pending = pendingCardBurstRef.current;
    if (!pending) return;
    pendingCardBurstRef.current = null;
    setCardCaptureFx(null);
    const timer = setTimeout(() => {
      setCaptureFx(pending);
      if (captureFxTimerRef.current) clearTimeout(captureFxTimerRef.current);
      captureFxTimerRef.current = setTimeout(() => setCaptureFx(null), CAPTURE_FX_MS);
    }, CAPTURE_FX_AFTER_CARD_MS);
    return () => clearTimeout(timer);
  }, [view.clash]);

  // Lower only the gates that can hold ROLL: the walk, the settle and the capture
  // burst. The clash card's held burst is deliberately untouched, so a watchdog that
  // fires while the card is still up does not eat the card's own effect.
  const clearMoveGate = () => {
    if (animTimerRef.current) clearInterval(animTimerRef.current);
    if (moveSettleTimerRef.current) clearTimeout(moveSettleTimerRef.current);
    animTimerRef.current = null;
    moveSettleTimerRef.current = null;
    setAnimatingPiece(null);
    setIsMovingPiece(false);
    setCaptureFx(null);
  };

  // Drop every local part of a move's presentation and put the flags back at rest.
  // Used by an authoritative join snapshot: whatever frame was missed, the next state
  // read must not stay gated by a dead animation.
  const clearMoveFx = () => {
    clearMoveGate();
    if (captureFxTimerRef.current) clearTimeout(captureFxTimerRef.current);
    captureFxTimerRef.current = null;
    pendingCardBurstRef.current = null;
    setCardCaptureFx(null);
  };

  return {
    moveLogs,
    setMoveLogs,
    moveLogContainerRef,
    effectiveTurn,
    turnSwapNotice,
    setTurnSwapNotice,
    animatingPiece,
    setAnimatingPiece,
    animTimerRef,
    isMovingPiece,
    setIsMovingPiece,
    captureFx,
    setCaptureFx,
    captureFxTimerRef,
    moveSettleTimerRef,
    clearMoveGate,
    clearMoveFx,
    cardCaptureFx,
    setCardCaptureFx,
    pendingCardBurstRef,
    flashCard,
    setFlashCard,
    flashCardSeq,
    goalFx,
    setGoalFx,
    goalFxSeq,
    goalFxEndsAtRef,
    goalFxTimerRef,
    resultCardOpen,
    roomClosesLabel,
  };
}

