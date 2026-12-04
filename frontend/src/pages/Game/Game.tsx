import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { avatarSeed, localizedBotName, localizedColor } from '../../utils/botName';
import { applyEvent, initialView } from '../../game/reducer';
import { LOG_CAP, type LogEntry, type PlayerColor, type PlayerMeta } from '../../game/types';
import { stepToCell } from '../../game/boardGeometry';
import {
  CAPTURE_CARD_GRACE_MS,
  CAPTURE_CARD_MS,
  CARD_HOLD_MARGIN_MS,
  MOVE_STEP_ANIM_MS,
} from '../../__shared__/timing.constants';
import {
  PENDING_MOVE_GUARD_MS,
  RESULTS_MODAL_DELAY_MS,
  MOVE_FX_WATCHDOG_MS,
  clashCardMs,
  diceRollMs,
  fallbackRollPlan,
  goalCelebrationMs,
} from '../../game/timing';
import { isRollPlan } from '../../__shared__/roll.types';

type DiceTapEvent = { rollId?: unknown; elapsedMs?: unknown; flops?: unknown };
import { navigate } from '../../router';
import { connectSocket } from '../../socket';
import type { RoomRules } from '../../socket';
import { postApi, translateErrorCode } from '../../api';
import { useApp, type ResultPlayer } from '../../store';
import { SEAT_HUES, seatsAsResultPlayers } from './gamePageHelpers';
import { rowAsLastResult, withLog, type SeatResultAnswer } from './gameResultMapping';
import { CARD_ROOM_OVERHANG, WALL_BREAKER_PANEL_GAP, WALL_BREAKER_PANEL_W } from './gameLayoutConstants';
import { SEAT_COLORS } from '../../theme';
import { GameBoardColumn } from './GameBoardColumn';
import { GameChatPanel } from './GameChatPanel';
import { GameHeader } from './GameHeader';
import { PilotRoster } from './PilotRoster';
import { TacticalSidebar } from './TacticalSidebar';
import type { ChatCardLine } from '../../components/chatCardTypes';
import { useGameChat } from './useGameChat';
import { useGameFx } from './useGameFx';
import { useGameLayoutFit } from './useGameLayoutFit';
import { useRollController } from './useRollController';
import { useWallBreaker } from './useWallBreaker';
import { GameModals } from './GameModals';
import { retroAudio } from '../../utils/audio';
import {
  CRT_SCREEN,
  APP_WRAPPER,
  RETRO_WINDOW,
  WINDOW_HEADER,
  GAME_WINDOW_HEADER_EXTRA,
  WINDOW_BODY,
  RETRO_BTN,
} from '../../styles/tw';

// ─── MODULE HELPERS ───

// Where a capture's burst belongs on screen: the viewport centre of the cell the mover landed on.
function captureBurstAnchor(
  color: PlayerColor,
  to: number,
): { color: string; x: number; y: number } | null {
  if (to < 1 || to > 57) return null;
  const cell = stepToCell(color, to);
  if (!cell) return null;
  const el = document.querySelector(`[data-cell="${cell.r},${cell.c}"]`);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0) return null;
  return {
    color: SEAT_HUES[color],
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export function Game() {

  // ─── STORE, IDENTITY AND SEAT HELPERS ───
  const { t } = useTranslation();
  const {
    user,
    activeMatch,
    seats,
    setPlaying,
    lastResult,
    setLastResult,
    setActiveMatch,
    guestSetup,
  } = useApp();
  // Guests are a memory-only handoff. `activeMatch.isGuest` is what every exit
  // and the end card branch on; it is NOT the same as mode === 'pve' (a
  // signed-in player's PvE game is that too).
  const isGuest = activeMatch?.isGuest === true;
  // The name this guest appears under. A ref, as with userRef, because the socket
  // effect must not reconnect on a language change.
  const guestNameRef = useRef(t('guest.playerName'));
  guestNameRef.current = t('guest.playerName');

  // The socket-connect effect keys on gameId/token only, so patching
  // activeMatch later can't reopen the socket; its handlers read this ref to
  // still see those patches (see the game docs, Implementation Notes).
  const activeMatchRef = useRef(activeMatch);
  activeMatchRef.current = activeMatch;
  // The same trap applies to the identity: the socket handlers below outlive the
  // render that created the socket, so a mid-match rename would have the OLD
  // display name resent on a reconnect (and written back onto the seat).
  const userRef = useRef(user);
  userRef.current = user;
  // Whether this socket has been accepted by the engine, i.e. whether it holds a seat at all.
  const joinedRef = useRef(false);

  // Custom names typed into the Lobby seat-setup for local (hotseat) seats, keyed
  // by the colour that seat owns: the card's colour IS the seat, so no index maps
  // to a colour any more. The host seat (`you`) uses the real username instead.
  const localNames = useMemo<Partial<Record<PlayerColor, string>>>(() => {
    const names: Partial<Record<PlayerColor, string>> = {};
    for (const seat of seats) if (seat.type === 'player') names[seat.color] = seat.name;
    return names;
  }, [seats]);
  // Seat label for the move log / podium rows: a hotseat seat's name first (a typed one, or the raw
  // `player-<color>` id the lobby wrote, both localized the same way), then the engine's display
  // label (bots carry "bot-<color> (<assistant>)"), then the raw id.
  const seatLabel = (p: {
    color: PlayerColor;
    username: string;
    displayName?: string;
    isBot: boolean;
  }): string =>
    localizedBotName(t, localNames[p.color]) ||
    localizedBotName(t, p.displayName) ||
    localizedBotName(t, p.username) ||
    (p.isBot ? t('common.bot') : 'Pilot');
  // "Is this seat mine?" keys on the immutable account id. Only a legacy seat with no
  // id falls back to the account username; a display name is a label, never a key.
  const isMySeat = (
    p: { userId?: string; username: string },
    me: { id?: string; username?: string } | null = user,
  ): boolean => {
    const accountId = me?.id;
    const loginName = me?.username;
    return (!!accountId && p.userId === accountId) || (!p.userId && p.username === loginName);
  };
  // Seeded name for a seat's generated avatar. A bot has no account, so it uses the
  // assistant name the lobby gave that seat, the same name the invoice seeds from.
  const seatAvatarName = (p: PlayerMeta): string =>
    p.isBot ? avatarSeed(p.displayName ?? p.username) : p.username;
  // Maps the live roster to `LastResult.players`, carrying each seat's avatar
  // facts. A `winner` is recorded as four pieces because the view lags the winning
  // move. Hotseat is described in docs/frontend/Frontend-game-module.md.
  const toResultPlayers = (players: PlayerMeta[], winner?: PlayerColor): ResultPlayer[] => {
    const match = activeMatchRef.current;
    const me = userRef.current;
    const hostSeatColor = match?.mode === 'hotseat' ? match.color : null;
    return players
      .filter((p) => p.status !== 'inactive')
      .map((p) => {
        const isHostSeat = hostSeatColor !== null && p.color === hostSeatColor;
        return {
          color: p.color,
          // A bot row keeps its raw `bot-<color> (<assistant>)` label: the invoice
          // re-localizes it and seeds the same avatar the lobby table uses.
          username: p.isBot ? (p.displayName ?? p.username) : seatLabel(p),
          isBot: p.isBot,
          piecesInGoal: p.color === winner ? 4 : p.piecesInGoal,
          userId: isHostSeat ? me?.id : p.userId,
          hasAvatarPhoto: isHostSeat ? (me?.hasAvatarPhoto ?? false) : (p.hasAvatarPhoto ?? false),
          avatarStyle: isHostSeat ? (me?.avatarStyle ?? null) : (p.avatarStyle ?? null),
          // A seat that left is not a finisher: the card keeps its name and gives it
          // no rank badge, so a dropped player is never crowned over the real winner.
          abandoned: p.status === 'exited',
        };
      });
  };

  // ─── ENGINE STATE ───
  const socketRef = useRef<ReturnType<typeof connectSocket> | null>(null);
  // Once the database says this match is decided, the page never asks for a seat again
  // (M1): a refused join_game re-emits on every reconnect, and each one ends in the same
  // banner over a board that cannot move.
  const matchOverRef = useRef(false);
  const [view, dispatch] = useReducer(applyEvent, null, () =>
    initialView(activeMatch?.color ?? 'red'),
  );
  const viewRef = useRef(view);
  viewRef.current = view;
  const isGameEnded = lastResult != null || view.status === 'finished';

  const {
    chatLines,
    replaceChatLines,
    appendChatLine,
    chatConnected,
    setChatConnected,
    chatStatus,
    setChatStatus,
    chatNameColor,
    nameTarget,
    setNameTarget,
    friends,
    requests,
    friendsLoading,
    refreshFriends,
    sendChatLine,
  } = useGameChat({ view, socketRef });

  // Reserved engine-error banner: localized text of the last engine socket error
  // (see the 'error' handler below), auto-cleared after a short delay.
  const [engineError, setEngineError] = useState<string | null>(null);
  const engineErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ─── SHELL STATE AND CONTROLS ───
  const [playAgainError, setPlayAgainError] = useState<string | null>(null);

  const [crtEnabled, setCrtEnabled] = useState(true);
  const [soundMuted, setSoundMuted] = useState(retroAudio.muted);
  const [isAbortModalOpen, setIsAbortModalOpen] = useState(false);
  const [isSystemModalOpen, setIsSystemModalOpen] = useState(false);
  const [isControlsModalOpen, setIsControlsModalOpen] = useState(false);

  const toggleSound = () => {
    const isMuted = retroAudio.toggleMute();
    setSoundMuted(isMuted);
    if (!isMuted) {
      retroAudio.playUiBeep(520, 0.06);
    }
  };

  const [codeCopied, setCodeCopied] = useState(false);
  const [showResultsModal, setShowResultsModal] = useState(false);

  const copyRoomCode = () => {
    if (!activeMatch?.inviteCode) return;
    retroAudio.playUiBeep(720, 0.06);
    navigator.clipboard
      .writeText(activeMatch.inviteCode)
      .then(() => {
        setCodeCopied(true);
        setTimeout(() => setCodeCopied(false), 1500);
      })
      .catch((err) => {
        console.error('Failed to copy room code:', err);
      });
  };

  // The key-shift row's own count. Re-enabling the mutator restores this instead of
  // resetting to 1, while the room's canonical value stays `view.clashKeyShift` (the
  // engine forces 0 when clash is off, so the view cannot remember the count for us).
  const [clashShiftCount, setClashShiftCount] = useState<1 | 2>(1);

  // ─── ROLL, FX AND WALL BREAKER ───
  // Set when move_piece emits, cleared on piece_moved/rejection: blocks a
  // second click from firing a duplicate move the engine rejects.
  const pendingMoveRef = useRef(false);
  const isMovingPieceRef = useRef(false);
  // Set when a remote move frame overtakes the die that roll is still drawing. The
  // landing then settles the die and keeps the roll's log line, but must not dispatch
  // the older `dice_rolled` (it would rewind `currentTurn`/`legalMoves` to the pre-move
  // roll). Cleared by the next roll's frame.
  const rollSupersededRef = useRef(false);
  // Backstop for the move presentation flags. Armed on every `piece_moved` with the
  // longest walk that move can play; if a frame/timer is ever lost, it puts the flags
  // (and the turn gate) back at rest instead of leaving ROLL withheld until a reload.
  const moveFxWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canRollRef = useRef(false);
  // The roll guard is TIME-bounded, not tied to the card's state: the state lingers until
  // the next event (25.6 item 3), but a roll must reopen once the card has visually gone,
  // or the capturer's own bonus re-roll would deadlock behind a card nothing else clears.
  const flashCardGuardUntilRef = useRef(0);
  const {
    isRolling,
    isRollingRef,
    remoteRollRef,
    rollStartRef,
    rollBeganAtRef,
    rollLandAtRef,
    rollLandFnRef,
    rollPlan,
    rollPlanRef,
    dieTapAt,
    dieTapFlops,
    rollFace,
    setRollFace,
    beginRoll,
    beginRemoteRoll,
    adoptLocalRoll,
    applyRemoteTap,
    resetRoll,
    tapDie,
    clearRollTimers,
  } = useRollController({
    canRollRef,
    flashCardGuardUntilRef,
    isMovingPieceRef,
    pendingMoveRef,
    socketRef,
    viewRef,
  });
  const {
    moveLogs,
    setMoveLogs,
    moveLogContainerRef,
    effectiveTurn,
    turnSwapNotice,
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
  } = useGameFx({ view, isRolling, t, localNames });
  const {
    wallBreakMoves,
    breakerArmed,
    toggleWallBreakArm,
    showWallBreakerColumn,
    skipWallBreak,
  } = useWallBreaker({
    view,
    viewRef,
    socketRef,
    isRolling,
    isRollingRef,
    isMovingPieceRef,
    pendingMoveRef,
  });

  // A move presentation can never outlive its own walk: this is the one place that
  // lowers the flags if a socket frame or timer is lost. It re-arms on every move, so
  // an old watchdog cannot cut a newer move short.
  const armMoveFxWatchdog = (ms: number) => {
    if (moveFxWatchdogRef.current) clearTimeout(moveFxWatchdogRef.current);
    moveFxWatchdogRef.current = setTimeout(() => {
      moveFxWatchdogRef.current = null;
      clearMoveGate();
      isMovingPieceRef.current = false;
      pendingMoveRef.current = false;
    }, ms);
  };
  const forceClearMoveFx = () => {
    if (moveFxWatchdogRef.current) clearTimeout(moveFxWatchdogRef.current);
    moveFxWatchdogRef.current = null;
    rollSupersededRef.current = false;
    clearMoveFx();
    isMovingPieceRef.current = false;
    pendingMoveRef.current = false;
  };

  // ─── ROSTER AND LAYOUT ───
  // The waiting rail draws the room's own seats in turn order: `view.players` is one entry
  // per seat, so sorting it by `SEAT_COLORS` shows the rotation and no seat index is involved.
  const waitingRailColors: PlayerColor[] =
    view.players.length > 0
      ? [...view.players]
          .sort((a, b) => SEAT_COLORS.indexOf(a.color) - SEAT_COLORS.indexOf(b.color))
          .map((p) => p.color)
      : SEAT_COLORS.slice(0, activeMatch?.playerCount ?? SEAT_COLORS.length);
  const railColors: PlayerColor[] = view.status === 'waiting' ? waitingRailColors : SEAT_COLORS;
  // One list feeds both grid tracks: waiting renders every rail card, an active room
  // only seats the view lists as non-inactive. Math.max(1, ...) keeps one row.
  const visibleSeats: PlayerColor[] =
    view.status === 'waiting'
      ? railColors
      : railColors.filter((ck) => {
          const seat = view.players.find((p) => p.color === ck);
          return Boolean(seat && seat.status !== 'inactive');
        });
  // How far the roster box reaches past its grid track: the panel's span in clash mode,
  // plus the same extra room for the display names in every room, so the cards are
  // equally wide either way.
  const rosterOverhang = showWallBreakerColumn
    ? CARD_ROOM_OVERHANG + WALL_BREAKER_PANEL_W + WALL_BREAKER_PANEL_GAP
    : CARD_ROOM_OVERHANG;
  // Both fitted layouts have a panel overhanging its column, so the board placement
  // below is centred at 1280 px and in the narrower tablet-landscape variant; only the
  // stacked below-1024 layout keeps the panels above and below the board.
  const {
    fittedLayout,
    tabletLayout,
    compactFit,
    cornerBanner,
    fitRef,
    headerRef,
    controlsRef,
    actionsRef,
    fitHeights,
    fitZoom,
    boardMaxWidth,
    boardMarginRight,
  } = useGameLayoutFit({
    rosterOverhang,
    status: view.status,
    clashMode: view.clashMode,
    isGameEnded,
    mode: activeMatch?.mode,
  });

  // ─── EFFECTS ───
  useEffect(() => {
    const savedCrt = localStorage.getItem('retro_crt');
    if (savedCrt === 'false') {
      setCrtEnabled(false);
    }
  }, []);

  // Set presence status
  useEffect(() => {
    setPlaying(true);
    return () => setPlaying(false);
  }, [setPlaying]);

  // Connect to engine via Socket.IO
  useEffect(() => {
    if (!activeMatch) return;

    // ─── SOCKET SETUP ───
    const socket = connectSocket(activeMatch.token);
    socketRef.current = socket;
    matchOverRef.current = false;

    // Refresh safety: a pre-upgrade cached activeMatch may lack `mode`. Re-derive
    // it from the match record so hotseat/PvE can't collapse into a PvP rejoin.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- cached activeMatch may lack mode after a browser refresh
    if (activeMatch && !activeMatch.mode) {
      fetch('/api/games/mine', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((rooms: Array<{ id: string; gameType?: string }> | null) => {
          const current = activeMatchRef.current;
          if (!current) return;
          const room = rooms?.find((x) => x.id === current.gameId);
          if (room?.gameType) {
            const mode =
              room.gameType === 'PVP' ? 'pvp' : room.gameType === 'PVE' ? 'pve' : 'hotseat';
            // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- cached activeMatch may lack playerCount
            setActiveMatch({ ...current, mode, playerCount: current.playerCount ?? 4 });
          }
        })
        .catch(() => undefined);
    }

    // The result read (M1): what this seat's match did, from the database.
    const querySeatResult = async (gameId: string) => {
      if (matchOverRef.current) return;
      try {
        const res = await fetch(`/api/game/${gameId}/result`, { credentials: 'include' });
        if (!res.ok) return;
        const answer = (await res.json()) as SeatResultAnswer;
        if (answer.state !== 'finished' || !answer.row) return;
        matchOverRef.current = true;
        setLastResult(rowAsLastResult(answer.row));
        setShowResultsModal(true);
      } catch {
        // Offline or a 5xx: the card the page already holds stays the answer.
      }
    };
    // Signal one: a mount whose match is already terminal. The read is cheap and the
    // room decides whether there is anything to show, so it runs on every mount rather
    // than guessing from local state.
    void querySeatResult(activeMatch.gameId);

    // ─── CONNECTION ───
    socket.on('connect', () => {
      const current = activeMatchRef.current;
      setChatConnected(true);
      if (!current) return;
      // A decided match is never re-joined: the read above already answered for it.
      if (matchOverRef.current) return;
      const me = userRef.current;
      // Hotseat: one physical device controls every seat. The engine has no
      // separate accounts to join with, so this single socket must join_game for
      // every local color up front.
      if (current.mode === 'hotseat') {
        for (const ck of Object.keys(localNames) as PlayerColor[]) {
          socket.emit('join_game', current.gameId, ck, undefined, localNames[ck]);
        }
      }
      socket.emit(
        'join_game',
        current.gameId,
        current.color,
        me?.id,
        // A guest has no `me`; the engine also defaults to 'Guest' when nothing
        // arrives, so this only localizes the label.
        me?.displayName ?? (current.isGuest ? guestNameRef.current : undefined),
      );
    });

    socket.on('connect_error', (err: Error) => {
      console.error('[socket] connect_error', err.message);
    });

    socket.on('disconnect', () => {
      // A dropped socket ends the roll's clock too: nothing will ever land it.
      resetRoll();
      setChatConnected(false);
    });

    // ─── FOCUS AND JOIN ───

    // The other half of the reconnect budget (socket.ts): a frozen or backgrounded
    // tab stops counting attempts, so being looked at again is the trigger, and the
    // seat's own window decides whether that brings the player back.
    const revive = () => {
      if (!socket.connected) socket.connect();
    };
    const reviveOnVisible = () => {
      if (document.visibilityState === 'visible') revive();
    };
    window.addEventListener('focus', revive);
    document.addEventListener('visibilitychange', reviveOnVisible);

    socket.on('game_joined', (state) => {
      joinedRef.current = true;
      dispatch({ type: 'game_joined', ...(state as object) });
      // The snapshot supersedes every local presentation: any walk, roll or card a
      // disconnected/reloaded client missed is not allowed to gate the new state.
      forceClearMoveFx();
      resetRoll();
      // The snapshot is the reconciliation point: a reload, a rejoin, a second tab or an
      // engine restart rebuild the whole panel from the log the engine stored. The
      // stored order is oldest-first; the panel renders newest-first.
      setMoveLogs([...((state as { log?: LogEntry[] }).log ?? [])].reverse().slice(0, LOG_CAP));
    });

    // The room channel: `chat:history` arrives after `game_joined`, already filtered for this
    // seat, and replaces the local copy. `chat:message` is one live line, deduped by id.
    // `useChatFeed` owns both rules.
    socket.on('chat:history', (payload: { lines?: ChatCardLine[] } = {}) => {
      replaceChatLines(payload.lines);
    });
    socket.on('chat:message', (payload: { line?: ChatCardLine } = {}) => {
      appendChatLine(payload.line);
    });

    // ─── ENGINE HANDLER ───
    const handleEngineEvent = (state: unknown) => {
      const type = (state as { type?: string }).type;

      // ─── PENDING ROLL FLUSH ───

      // A roll is not dispatched where it arrives: the reducer sees it when the die lands, so the moves
      // do not light up mid-spin. Every other frame is applied on arrival, which means a frame that
      // follows a roll on the wire but beats its landing reaches the reducer FIRST.
      if (type !== 'piece_moved') {
        const pendingLand = rollLandFnRef.current;
        if (pendingLand) pendingLand();
      }

      // ─── DICE ROLLED ───
      if (type === 'dice_rolled') {
        // A roll ends the beat the flash card explains (25.6 item 3).
        setFlashCard(null);
        const e = state as {
          value: number;
          bonusRoll: boolean;
          forfeited?: boolean;
          log?: LogEntry[];
          roll?: unknown;
        };
        retroAudio.playLaserSound();
        const arrivedAt = performance.now();
        rollSupersededRef.current = false;
        // The engine's plan is authoritative. An older engine that sends none gets the
        // shared human fallback, so a mixed deploy still lands on the same total.
        const plan = isRollPlan(e.roll) ? e.roll : fallbackRollPlan();
        // The face FLOP settles on, handed to the die now: the reducer takes the frame at
        // the landing, so `view.diceValue` is still the previous face while the die turns.
        setRollFace(e.value);
        // Everything the landing does, in one body: a brake moves the landing
        // earlier and a slow answer moves it later, and neither path skips the
        // dispatch or the log.
        const land = () => {
          const superseded = rollSupersededRef.current;
          rollSupersededRef.current = false;
          resetRoll();
          // A move frame that arrived first is the newer truth: keep the roll's line,
          // never re-apply its turn/legal-move snapshot over the move.
          if (!superseded) dispatch({ type: 'dice_rolled', ...(state as object) });
          // The engine wrote the line (a roll, or the third-six forfeit) and the frame
          // carries it; the panel never derives one of its own.
          setMoveLogs((prev) => withLog(prev, e.log));
        };
        rollLandFnRef.current = land;
        const start = rollStartRef.current;
        if (start == null) {
          // A roll this device did not start (an opponent's or a bot's): the frame carries
          // the plan, and this watcher's clock begins at its arrival.
          beginRemoteRoll(plan, e.value, arrivedAt);
          return;
        }
        // This device's roll. The plan is adopted in the candidate slot; the boundary
        // commit decides whether it or the fallback shapes the spin.
        adoptLocalRoll(plan, e.value, arrivedAt);
        return;
      }

      // ─── OTHER FRAMES ───
      if (type !== 'piece_moved') {
        dispatch({ type: type ?? 'state_update', ...(state as object) });
      }

      // ─── PIECE MOVED ───
      if (type === 'piece_moved') {
        // A remote die can still be in the air when its move frame arrives (the client
        // draws every roll for the full ceiling, the bot acts sooner). The move is the
        // newer truth: mark the pending landing so it settles the die and keeps its log
        // line, but never re-applies the older roll's turn/legal-move snapshot.
        if (rollStartRef.current == null && rollLandFnRef.current != null) {
          rollSupersededRef.current = true;
        }
        // A move ends the beat the previous card explained (25.6 item 3); this move's own
        // capture re-mounts it below once the walk finishes.
        setFlashCard(null);
        pendingMoveRef.current = false;
        isMovingPieceRef.current = true;
        setIsMovingPiece(true);
        const e = state as {
          pieceId: string;
          color: PlayerColor;
          captured: boolean;
          capturedPieceIds?: string[];
          from: number;
          to: number;
          path?: number[];
          // Set when the path ends inside the home lane (52-56): a corridor, not an
          // arrival, so nothing celebrates it.
          enteredHome?: boolean;
          // Set only when the path ends ON the goal (57): the arrival gets its own beat
          // (32.5) on top of the walk, and this is the move the ramp belongs to.
          reachedGoal?: boolean;
          // Set only when this move settled a clash: the result card is about to take the
          // screen, which moves the capture burst out of the board (see below).
          clashOutcome?: 'attacker_won' | 'defender_won';
          // The lines the engine wrote for this move (a capture and its re-roll, or the
          // repulse). The panel renders these; it derives none of its own.
          log?: LogEntry[];
        };
        const path = e.path ?? [];
        // What is left of a spin in flight. Measured here rather than where the walk is
        // scheduled, because the celebration's end is dated below and the roll's tail is part
        // of it.
        const rollWait = !(isRollingRef.current || remoteRollRef.current)
          ? 0
          : rollLandAtRef.current == null
            ? rollPlanRef.current
              ? diceRollMs(rollPlanRef.current)
              : 0
            : Math.max(0, rollLandAtRef.current - performance.now());
        // The move owns the flags for at most its roll tail, its walk and the longer
        // settle (600 on a capture). Past that the watchdog lowers them: a lost settle
        // timer must never keep the turn pill/ROLL gated until a reload.
        armMoveFxWatchdog(
          rollWait + path.length * MOVE_STEP_ANIM_MS + 600 + MOVE_FX_WATCHDOG_MS,
        );
        // A goal path is the one move whose beat outlives the walk, so date the result modal here:
        // roll tail, walk length, then the chosen celebration. `enterGoal` below must not write
        // this; there is one writer.
        if (e.reachedGoal) {
          goalFxEndsAtRef.current =
            performance.now() +
            rollWait +
            path.length * MOVE_STEP_ANIM_MS +
            goalCelebrationMs(viewRef.current.captureFx);
        }

        const finishMove = () => {
          if (animTimerRef.current) {
            clearInterval(animTimerRef.current);
            animTimerRef.current = null;
          }
          setAnimatingPiece(null);
          dispatch({ type: 'piece_moved', ...(state as object) });
          // The engine wrote this move's lines (a capture and its re-roll, or the repulse
          // that sent the attacker home) and the frame carries them.
          setMoveLogs((prev) => withLog(prev, e.log));
          if (e.captured) {
            retroAudio.playExplosionSound();
            if (e.clashOutcome) {
              // The clash result card is taking the screen in this same frame, and the board's burst would burn
              // down behind its backdrop. So the card gets a dim copy at the landing cell now, and the real
              // burst is held until the card goes (the `view.clash` effect below).
              pendingCardBurstRef.current = { color: e.color, to: e.to };
              setCardCaptureFx(captureBurstAnchor(e.color, e.to));
            } else {
              setCaptureFx({ color: e.color, to: e.to });
              // The opt-in flash card rides above the board's own burst (25.6). Only the non-clash path paints
              // it, and only when the room turned the rule on.
              const live = viewRef.current;
              if (live.captureFx) {
                const victim =
                  live.pieces.find((p) => (e.capturedPieceIds ?? []).includes(p.id))?.color ??
                  e.color;
                setFlashCard({
                  id: ++flashCardSeq.current,
                  attacker: e.color,
                  defender: victim,
                });
                flashCardGuardUntilRef.current =
                  performance.now() + CAPTURE_CARD_MS + CAPTURE_CARD_GRACE_MS;
              }
            }
          }
          const settleMs = e.captured ? 600 : 350;
          if (moveSettleTimerRef.current) clearTimeout(moveSettleTimerRef.current);
          moveSettleTimerRef.current = setTimeout(() => {
            moveSettleTimerRef.current = null;
            setCaptureFx(null);
            isMovingPieceRef.current = false;
            setIsMovingPiece(false);
          }, settleMs);
        };

        const enterGoal = () => {
          // The cell the piece just left: the step before the last one, and for a one-step path the step it
          // came from.
          const leftStep = path.length > 1 ? path[path.length - 2] : e.from;
          const anchor = captureBurstAnchor(e.color, leftStep);
          const animations = viewRef.current.captureFx;
          const celebrationMs = goalCelebrationMs(animations);
          // The fanfare is NOT the rule's: a room with the acts switched off still hears the
          // piece arrive. `retroAudio` is the master switch's business and nothing else's.
          retroAudio.playFanfare();
          // Pre-dispatch, so the arriving piece is counted here by hand.
          const count = Math.min(
            4,
            viewRef.current.pieces.filter((p) => p.color === e.color && p.isInGoal).length + 1,
          );
          if (goalFxTimerRef.current) clearTimeout(goalFxTimerRef.current);
          goalFxTimerRef.current = setTimeout(() => setGoalFx(null), celebrationMs);
          setGoalFx({
            id: ++goalFxSeq.current,
            color: e.color,
            // A cell that cannot be measured (a layout mid-resize) still gets its
            // celebration, from the middle of the screen rather than nowhere.
            x: anchor?.x ?? window.innerWidth / 2,
            y: anchor?.y ?? window.innerHeight / 2,
            count,
          });
        };

        const runStepAnimation = () => {
          retroAudio.playUiBeep(580, 0.06, 'sine');

          if (path.length > 1) {
            if (animTimerRef.current) clearInterval(animTimerRef.current);
            let i = 0;
            setAnimatingPiece({ pieceId: e.pieceId, step: path[0] });
            animTimerRef.current = setInterval(() => {
              i++;
              if (i >= path.length) {
                finishMove();
                return;
              }
              setAnimatingPiece({ pieceId: e.pieceId, step: path[i] });
              // The last tick of a path onto the goal: the piece is off the board from this
              // frame on, so this is where the arrival is drawn, by the setter that lands
              // it, and never by a second pass over the path.
              if (i === path.length - 1 && e.reachedGoal) enterGoal();
            }, MOVE_STEP_ANIM_MS);
          } else if (path.length === 1) {
            setAnimatingPiece({ pieceId: e.pieceId, step: path[0] });
            if (e.reachedGoal) enterGoal();
            setTimeout(() => {
              finishMove();
            }, MOVE_STEP_ANIM_MS);
          } else {
            finishMove();
          }
        };

        if (isRollingRef.current) {
          // Wait out what is LEFT of the spin rather than the whole constant: a braked roll is
          // shorter, and the walk starts on the landed face. The same remainder was measured
          // above, where the goal's end was dated with it.
          setTimeout(runStepAnimation, rollWait);
        } else {
          runStepAnimation();
        }
      } else if (type === 'lobby_update') {
        // ─── LOBBY UPDATE ───
        const e = state as {
          players: Array<{
            username: string;
            displayName?: string;
            userId?: string;
            color: PlayerColor;
          }>;
        };
        const me = userRef.current;
        const mine = e.players.find((p) => isMySeat(p, me));
        if (mine && mine.color !== viewRef.current.myColor && activeMatchRef.current) {
          dispatch({ type: 'my_color_changed', color: mine.color });
          socket.emit(
            'join_game',
            activeMatchRef.current.gameId,
            mine.color,
            me?.id,
            me?.displayName,
          );
          setActiveMatch({ ...activeMatchRef.current, color: mine.color });
        }
      } else if (type === 'turn_skipped') {
        // ─── TURN SKIPPED ───

        // The held turn passed without a move: the armed Wall Breaker exit was
        // declined. The reducer clears the moves and moves the turn on; the engine wrote
        // the line naming the seat that skipped, and the frame carries it.
        setMoveLogs((prev) => withLog(prev, (state as { log?: LogEntry[] }).log));
      } else if (type === 'game_ended') {
        // ─── GAME ENDED ───
        const e = state as { winner: PlayerColor; resultDetail: string };
        retroAudio.playUiBeep(1100, 0.3, 'sawtooth');
        // The winning seat is recorded as four pieces: its last move can still be
        // mid-animation, so the view can lag the final count.
        let endedPlayers = toResultPlayers(viewRef.current.players, e.winner);
        const matchAtEnd = activeMatchRef.current;
        if (
          matchAtEnd?.mode === 'pvp' &&
          matchAtEnd.playerCount &&
          endedPlayers.length > matchAtEnd.playerCount
        ) {
          endedPlayers = endedPlayers.slice(0, matchAtEnd.playerCount);
        }
        setLastResult({
          winner: e.winner,
          resultDetail: e.resultDetail,
          mode: matchAtEnd?.mode ?? 'pvp',
          playerCount: matchAtEnd?.playerCount ?? endedPlayers.length,
          players: endedPlayers,
          abandoned: false,
        });
        // A game can end on the goal that ended it, and that celebration is still playing, or, more
        // often, still ahead of the walk.
        const goalEndsAt = goalFxEndsAtRef.current;
        goalFxEndsAtRef.current = null;
        const celebrationLeft =
          goalEndsAt == null ? 0 : Math.max(0, goalEndsAt - performance.now());
        setTimeout(() => {
          setShowResultsModal(true);
        }, celebrationLeft + RESULTS_MODAL_DELAY_MS);
      }
    };

    // ─── EVENT REGISTRATION ───
    // The roller caught their die: watchers apply the roller's absolute flop count, while
    // the roller's own echo is ignored (it already played the branch locally).
    socket.on('dice_tapped', (e: DiceTapEvent) => {
      applyRemoteTap(e);
    });

    socket.on('state_update', handleEngineEvent);
    socket.on('dice_rolled', handleEngineEvent);
    socket.on('piece_moved', handleEngineEvent);
    // A held turn passed by Skip: no piece moved, the turn simply advanced.
    socket.on('turn_skipped', handleEngineEvent);
    socket.on('game_started', handleEngineEvent);
    socket.on('game_ended', handleEngineEvent);
    socket.on('player_exited', handleEngineEvent);
    socket.on('player_disconnected', handleEngineEvent);
    socket.on('player_reconnected', handleEngineEvent);
    socket.on('lobby_update', handleEngineEvent);
    socket.on('room_closing', handleEngineEvent);
    // Clash QTE frames: every phase is derived from the server-borne deadlines,
    // so the reducer merges each frame as it arrives.
    socket.on('clash_start', handleEngineEvent);
    socket.on('clash_phase', handleEngineEvent);
    socket.on('clash_press', handleEngineEvent);
    socket.on('clash_result', handleEngineEvent);
    // The result card's hold: the engine fixed the freeze at the shortened deadline.
    // The reducer keeps the card, which its own timer ends.
    socket.on('clash_card_released', handleEngineEvent);
    // The host flipped the room rules: the frame carries what the engine
    // actually persisted, not what was asked for.
    socket.on('modifiers_updated', handleEngineEvent);

    socket.on('player_aborted', (e: { color: PlayerColor; username: string; log?: LogEntry[] }) => {
      // The engine wrote the line into the snapshot and onto this frame; the panel
      // renders it as-is, so the departing seat is named the same way after a rejoin.
      setMoveLogs((prev) => withLog(prev, e.log));
    });

    const buildAbandonedResult = () => {
      let players: ResultPlayer[] = toResultPlayers(viewRef.current.players);

      if (players.length === 0 && Array.isArray(seats) && seats.length > 0) {
        players = seatsAsResultPlayers(seats, user?.username ?? 'You');
      }

      const matchNow = activeMatchRef.current;
      if (
        matchNow?.mode === 'pvp' &&
        matchNow.playerCount &&
        players.length > matchNow.playerCount
      ) {
        players = players.slice(0, matchNow.playerCount);
      }

      return {
        // No champion: a room that did not finish has none, and naming the seat that
        // held the turn crowned the player who had left.
        winner: viewRef.current.winner ?? null,
        resultDetail: 'abandoned',
        mode: matchNow?.mode ?? 'pvp',
        playerCount: matchNow?.playerCount ?? players.length,
        players,
        abandoned: true,
      };
    };

    socket.on('game_timeout', () => {
      setLastResult(buildAbandonedResult());
      setShowResultsModal(true);
    });
    socket.on('game_expired', () => {
      setLastResult(buildAbandonedResult());
      setShowResultsModal(true);
    });
    // The engine refused this seat: our grace window expired before the join
    // arrived. Show the end-of-match card instead of the board.
    socket.on('seat_expired', () => {
      setLastResult(buildAbandonedResult());
      setShowResultsModal(true);
    });

    socket.on('error', (msg: string) => {
      console.error('[engine]', msg);
      // Signal two (M1): the join was refused because the room is gone. The engine can
      // only say "not found"; the backend knows whether this seat has a result, so ask
      // it rather than leaving a banner over a board that will never move.
      if (msg === 'MATCH_GAME_NOT_FOUND') {
        const current = activeMatchRef.current;
        if (current) void querySeatResult(current.gameId);
      }
      // Engine errors carry i18n codes (lobby.ts): show the localized text in the
      // reserved banner. Unmapped messages stay console-only.
      const localized = translateErrorCode(msg);
      if (localized) {
        setEngineError(localized);
        if (engineErrorTimerRef.current) clearTimeout(engineErrorTimerRef.current);
        engineErrorTimerRef.current = setTimeout(() => setEngineError(null), 6000);
      }
      // A refused roll must not leave the die spinning: the turn did not start, so
      // there is nothing left to land. Only THIS device's roll is ours to cancel — a
      // remote landing still owes the reducer its `dice_rolled` frame.
      if (rollStartRef.current != null) resetRoll();
      pendingMoveRef.current = false;
    });

    // Signal three (M1): the reconnect budget (socket.ts) is spent, so no join is
    // coming from this socket. The seat may still hold a row, and the read is the only
    // way to find out.
    const onReconnectFailed = () => {
      const current = activeMatchRef.current;
      if (current) void querySeatResult(current.gameId);
    };
    socket.io.on('reconnect_failed', onReconnectFailed);

    // ─── TEARDOWN ───
    return () => {
      window.removeEventListener('focus', revive);
      document.removeEventListener('visibilitychange', reviveOnVisible);
      socket.io.off('reconnect_failed', onReconnectFailed);
      // Hotseat's teardown: leaving the page ends the room, so send `leave_game` rather than
      // disconnect. The engine closes a single-socket room at once, while a disconnect only arms
      // the grace window. Only the socket holding the seat sends it; PvP/PvE keep their windows.
      const leavingHotseat =
        joinedRef.current &&
        activeMatchRef.current?.mode === 'hotseat' &&
        viewRef.current.status !== 'finished';
      if (leavingHotseat) {
        socket.emit('leave_game');
        // Then close on a later tick: the goodbye is one frame on a WebSocket, but a
        // batched poll on the fallback transport, and closing in the same tick would
        // drop the batch it is sitting in.
        window.setTimeout(() => socket.disconnect(), 50);
      } else {
        socket.disconnect();
      }
      socketRef.current = null;
      if (animTimerRef.current) clearInterval(animTimerRef.current);
      animTimerRef.current = null;
      if (captureFxTimerRef.current) clearTimeout(captureFxTimerRef.current);
      captureFxTimerRef.current = null;
      if (moveSettleTimerRef.current) clearTimeout(moveSettleTimerRef.current);
      moveSettleTimerRef.current = null;
      if (moveFxWatchdogRef.current) clearTimeout(moveFxWatchdogRef.current);
      moveFxWatchdogRef.current = null;
      if (goalFxTimerRef.current) clearTimeout(goalFxTimerRef.current);
      goalFxTimerRef.current = null;
      goalFxEndsAtRef.current = null;
      if (engineErrorTimerRef.current) clearTimeout(engineErrorTimerRef.current);
      engineErrorTimerRef.current = null;
      clearRollTimers();
      setAnimatingPiece(null);
      setCaptureFx(null);
      setCardCaptureFx(null);
      setGoalFx(null);
      setFlashCard(null);
      pendingCardBurstRef.current = null;
    };
    // Keyed on identity fields only, never the whole activeMatch object, so
    // patching it after connect can't reopen the socket (see the game docs).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMatch?.gameId, activeMatch?.token, setLastResult]);

  useEffect(() => {
    if (activeMatch?.mode !== 'hotseat') return;
    if (view.status !== 'active' || view.currentTurn === viewRef.current.myColor) return;
    const seat = viewRef.current.players.find((p) => p.color === view.currentTurn);
    if (!seat || seat.isBot || seat.status !== 'active') return;
    dispatch({ type: 'my_color_changed', color: view.currentTurn });
    socketRef.current?.emit(
      'join_game',
      activeMatch.gameId,
      view.currentTurn,
      user?.id,
      localNames[view.currentTurn] ?? user?.displayName,
    );
  }, [view.currentTurn, view.status, activeMatch, localNames, user]);

  // ESC opens the abort confirmation, the shortcut the button advertises. A dialog
  // already on screen owns the key, so one press dismisses that layer instead of
  // stacking the abort card over it; a finished game has nothing left to abort.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat || !activeMatch || isGameEnded || isAbortModalOpen) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable))
        return;
      if (document.querySelector('[data-modal-state], [role="dialog"]')) return;
      e.preventDefault();
      setIsAbortModalOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMatch, isAbortModalOpen, isGameEnded]);

  // The result card appeared: tell the engine when it will be done. The forecast is in this client's
  // clock and is sent once per card, so a chain reports each round. It gates nothing locally; the
  // engine's release frame is the authority.
  const clashCardLength = clashCardMs(
    view.clashResult,
    view.clashResult?.attacker ?? view.clash?.attacker,
    view.captureFx,
  );
  useEffect(() => {
    const cardId = view.clashResult?.cardId;
    if (!cardId) return;
    socketRef.current?.emit('clash_card_hold', cardId, clashCardLength + CARD_HOLD_MARGIN_MS);
  }, [view.clashResult, clashCardLength]);

  useEffect(() => {
    if (view.clashKeyShift === 1 || view.clashKeyShift === 2)
      setClashShiftCount(view.clashKeyShift);
  }, [view.clashKeyShift]);

  // ─── NO-MATCH GUARD ───
  // If no match credentials exist, redirect back to lobby
  if (!activeMatch) {
    return (
      <>
        <div className={`${CRT_SCREEN} crt-screen ${crtEnabled ? 'relative' : ''}`} id="crtScreen">
          <div
            className={APP_WRAPPER}
            style={{
              minHeight: '100vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginLeft: 'auto',
              marginRight: 'auto',
              maxWidth: '100%',
              width: '100%',
            }}
          >
            <section
              className={RETRO_WINDOW}
              style={{ maxWidth: 460, width: '90%', margin: '0 auto' }}
            >
              <div className={`${WINDOW_HEADER} ${GAME_WINDOW_HEADER_EXTRA}`}>
                <span>{t('game.noActiveSessionTitle')}</span>
              </div>
              <div className={WINDOW_BODY} style={{ textAlign: 'center', padding: '30px 24px' }}>
                <div
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '0.85rem',
                    color: 'var(--accent-yellow)',
                    marginBottom: 10,
                  }}
                >
                  {t('game.noMatchCredentials')}
                </div>
                <div
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.85rem',
                    marginBottom: 24,
                    lineHeight: 1.5,
                  }}
                >
                  {t('game.noMatchCredentialsHint')}
                </div>
                <button
                  className={RETRO_BTN}
                  style={{ width: '100%', padding: '12px 0', fontSize: '0.8rem' }}
                  onClick={() => {
                    retroAudio.playUiBeep(600, 0.05);
                    navigate('/gamelobby');
                  }}
                >
                  &gt;_ {t('game.returnToLobbyBtn')}
                </button>
              </div>
            </section>
          </div>
        </div>
      </>
    );
  }

  // ─── ACTIONS ───
  const movePiece = (pieceId: string) => {
    // The clash overlay owns the board while the QTE (or its result card, which
    // the engine freezes input for) is up.
    if (viewRef.current.clash) return;
    if (isRolling || isRollingRef.current || isMovingPieceRef.current || pendingMoveRef.current)
      return;
    // A Wall Breaker exit is only ever sent while the player has armed it. The
    // board hides it from the tap targets too, so this is the second gate on the
    // same rule and a stray tap can never spend a token.
    const mine = viewRef.current.legalMoves.filter((m) => m.pieceId === pieceId);
    if (mine.length > 0 && mine.every((m) => m.spendsWallBreakerToken) && !breakerArmed) return;
    pendingMoveRef.current = true;
    retroAudio.playUiBeep(640, 0.05);
    socketRef.current?.emit('move_piece', pieceId);
    // Safety net: if the server never responds (dropped socket, etc.), clear the
    // guard so the next move is not blocked.
    setTimeout(() => {
      pendingMoveRef.current = false;
    }, PENDING_MOVE_GUARD_MS);
  };

  const markReady = () => {
    retroAudio.playUiBeep(1100, 0.1);
    socketRef.current?.emit('player_ready');
  };

  // One press of this player's clash key. The overlay matches the key; the server
  // proves ownership and applies the press cap, which discards a decoy pad press.
  const clashInput = (key: string, count = 1) => socketRef.current?.emit('clash_input', key, count);
  // Ends the cosmetic card. resultCardOpen keeps canRoll false until the engine's
  // resultCardUntil, so the freeze follows the engine clock, not this timer.
  const clearClash = () => dispatch({ type: 'clash_clear' });

  // The room rules travel as ONE object both ways, so a fifth rule is a field
  // rather than a fifth positional boolean. The engine enforces host-only
  // (MODIFIERS_HOST_ONLY) and echoes back what it actually persisted.
  const updateModifiers = (rules: RoomRules) => socketRef.current?.emit('update_modifiers', rules);

  // A rule toggle replaces the whole object, so the field it moved is the only one
  // that changes and the rest are echoed from the view rather than guessed.
  const emitRule = (patch: Partial<RoomRules>) =>
    updateModifiers({
      clashEnabled: view.clashMode,
      noSafeZones: view.noSafeZones,
      freeExit: view.freeExit,
      // The attack-animations flag rides every payload like the other rules.
      captureFx: view.captureFx,
      // The mutator's count rides every payload; the engine forces it to 0 while
      // clash mode is off.
      clashKeyShift: view.clashKeyShift,
      ...patch,
    });

  // The key-shift row goes through the same door, so every rule row sends one
  // complete object.
  const emitKeyShift = (next: 0 | 1 | 2) => emitRule({ clashKeyShift: next });

  const endGame = () => {
    retroAudio.playExplosionSound();
    // Two ways to end a room, and the room decides which (rows 2-4 of the leave/abort matrix): the
    // host closing a waiting room calls the host-only route, which tears the room down for everybody,
    // and everyone else leaves their own seat through the engine.
    const current = activeMatchRef.current;
    const isHostClosingWaitingRoom =
      viewRef.current.status === 'waiting' &&
      !!current?.gameId &&
      !!user?.id &&
      viewRef.current.hostId === user.id;
    if (isHostClosingWaitingRoom) {
      // Nobody is left to read a result card: the room is gone, so the page follows it
      // out the way the Return-to-lobby control does.
      void postApi(`/api/game/${current.gameId}/abort`, {})
        .catch(() => undefined)
        .then(() => {
          setLastResult(null);
          setShowResultsModal(false);
          setActiveMatch(null);
          navigate('/gamelobby');
        });
      return;
    }
    socketRef.current?.emit('end_game');

    let players: ResultPlayer[] = toResultPlayers(viewRef.current.players);

    if (players.length === 0 && Array.isArray(seats) && seats.length > 0) {
      players = seatsAsResultPlayers(seats, user?.username ?? 'You');
    }

    if (
      activeMatch.mode === 'pvp' &&
      activeMatch.playerCount &&
      players.length > activeMatch.playerCount
    ) {
      players = players.slice(0, activeMatch.playerCount);
    }

    setLastResult({
      // No champion: a room that did not finish has none, and naming the seat that
      // held the turn crowned the player who had left.
      winner: viewRef.current.winner ?? null,
      resultDetail: 'abandoned',
      mode: activeMatch.mode ?? 'pvp',
      playerCount: activeMatch.playerCount ?? players.length,
      players,
      abandoned: true,
    });
    setShowResultsModal(true);
  };

  // Guest "Play again": a fresh mint with the same seats and rules. The Game
  // component is keyed on gameId in App, so the new room remounts this page
  // cleanly instead of inheriting the finished board's local state.
  const playAgain = async () => {
    if (!guestSetup) {
      navigate('/guest');
      return;
    }
    setPlayAgainError(null);
    try {
      const res = await postApi<{
        gameId: string;
        token: string;
        engineUrl: string;
        color: PlayerColor;
        mode: 'pvp' | 'pve' | 'hotseat';
        playerCount: number;
        isGuest?: boolean;
      }>('/api/match/guest', guestSetup);
      setLastResult(null);
      setShowResultsModal(false);
      setActiveMatch({ ...res, isGuest: true });
      navigate(`/game?gameId=${res.gameId}`);
    } catch (error) {
      // GUEST_LIMITED / GUEST_CAPACITY arrive localized. The card stays open so
      // the message is read, not flashed away by a navigation.
      setPlayAgainError(error instanceof Error ? error.message : t('lobby.createFailed'));
    }
  };

  // ─── DERIVED RENDER STATE ───
  const isHotseat = activeMatch.mode === 'hotseat';
  // Waiting-for-reconnect banner: either the engine set `paused` (a PvP player
  // dropped during their own turn), or the turn is parked on a disconnected seat
  // (they dropped during another player's turn). PvE and hotseat never pause.
  const pausedSeat =
    view.players.find((p) => p.color === view.pauseTurnOwner) ??
    view.players.find((p) => p.color === effectiveTurn && p.status === 'disconnected');
  const isPausedForReconnect = Boolean(view.paused) || Boolean(pausedSeat);
  const pausedOwnerName = (() => {
    if (!isPausedForReconnect) return null;
    const color = view.pauseTurnOwner ?? effectiveTurn;
    // First non-empty candidate wins; the colour name is the final fallback.
    const candidates = [localNames[color], pausedSeat?.displayName, pausedSeat?.username];
    return candidates.find((name) => name) ?? localizedColor(t, color);
  })();
  const activeHumanTurn = view.players.some(
    (p) => p.color === effectiveTurn && p.status === 'active' && !p.isBot,
  );
  const seatIdentityMatches = view.players.some((p) => p.color === effectiveTurn && isMySeat(p));
  const isMyTurn =
    !isPausedForReconnect &&
    (isHotseat
      ? activeHumanTurn
      : effectiveTurn === view.myColor || (user != null && seatIdentityMatches));
  // status === 'active' closes a game-end race; the engine also refuses a roll outside
  // its phase. The client withholds the tap during the clash and its engine-timed card.
  const canRoll =
    view.status === 'active' &&
    !isPausedForReconnect &&
    isMyTurn &&
    !view.clash &&
    !resultCardOpen &&
    view.turnPhase !== 'WAITING_FOR_MOVE' &&
    view.legalMoves.length === 0 &&
    !animatingPiece &&
    !isMovingPiece &&
    !captureFx &&
    // A die already in the air (this device's or another seat's) is not a roll
    // opportunity. The ROLL button's own `isOwnRoll` only covers a local die.
    !isRolling;
  canRollRef.current = canRoll;
  // The roll THIS device started, as against one it is only watching. `isRolling` drives the die for
  // both, but the ROLL button and the status line belong to the local roll: a remote die must not
  // hold this page's button down (38. F).
  const isOwnRoll = isRolling && rollStartRef.current != null;
  // The Wall Breaker control: offered only while this device owns the turn and the
  // seat holds a token. Never on a 6, because that roll already leaves prison on the
  // room's rules, so no armed variant exists.
  const canOfferWallBreak =
    view.status === 'active' &&
    !isPausedForReconnect &&
    isMyTurn &&
    !view.clash &&
    wallBreakMoves.length > 0 &&
    (view.players.find((p) => p.color === view.currentTurn)?.wallBreakerTokens ?? 0) > 0 &&
    view.diceValue !== 6;
  // Skip exists for one situation: every legal move is token-priced, so the turn is
  // stuck unless the player spends a token. With an ordinary move available the
  // button stays inert. It is always visible in a clash room and greyed when false.
  const allMovesPriced =
    view.legalMoves.length > 0 && wallBreakMoves.length === view.legalMoves.length;
  const canSkipWallBreak =
    view.status === 'active' && !isPausedForReconnect && isMyTurn && !view.clash && allMovesPriced;
  const turnLabel =
    view.status === 'waiting'
      ? t('game.waitingRoomTitle').toUpperCase()
      : isPausedForReconnect && pausedOwnerName
        ? t('game.pausedForReconnectTitle', { name: pausedOwnerName.toUpperCase() })
        : isMyTurn
          ? t('game.yourTurnShort').toUpperCase()
          : t('game.botTurn', { name: localizedColor(t, effectiveTurn) }).toUpperCase();
  const turnAccent =
    view.status === 'waiting' ? 'var(--accent-cyan)' : SEAT_HUES[effectiveTurn] || '#00f0ff';
  // The status marquee only speaks when the pill cannot (20.5 step 1, settling 20.7 item 2): the
  // pill already names WAITING ROOM, YOUR TURN, a colour's turn and the paused seat, and the board
  // column prints the phase hint under the die, so those marquee rows said nothing new.
  const statusMarquee =
    turnSwapNotice ??
    (isPausedForReconnect && pausedOwnerName
      ? t('game.pausedForReconnectDetail', { name: pausedOwnerName })
      : null);
  // The tablet has no corner band, and a notice in flow would make the measured
  // header taller. Anchor it over the pill instead, so the header keeps its height
  // and the board's 480 px floor never moves; the stacked layout keeps it in flow.
  const marqueeOverlaysPill = fittedLayout && !cornerBanner;
  // The notice's one box, placed differently in the two layouts (20.5).
  const statusMarqueeBox =
    statusMarquee == null ? null : (
      <div
        style={{
          minHeight: 38,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '8px 14px',
          background: turnSwapNotice ? `${turnAccent}38` : `${turnAccent}18`,
          border: `1.5px solid ${turnAccent}`,
          boxShadow: turnSwapNotice ? `0 0 22px ${turnAccent}` : `0 0 12px ${turnAccent}66`,
          borderRadius: 4,
          textAlign: 'center',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.82rem',
          fontWeight: 'bold',
          color: turnAccent,
          transition:
            'background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease, color 0.25s ease',
          boxSizing: 'border-box',
          ...(cornerBanner
            ? {
                // `max-content` up to 640, not `100%`: the band is only as wide as the title column, and a box
                // that shrank to it would wrap a two-word notice at the narrowest corner width.
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                width: 'max-content',
                maxWidth: 640,
              }
            : marqueeOverlaysPill
              ? {
                  // Same width and height budget as the in-flow box, pinned over the
                  // turn pill's own line so the header keeps the height it measured.
                  position: 'absolute',
                  left: '50%',
                  bottom: 5,
                  transform: 'translateX(-50%)',
                  width: '100%',
                  maxWidth: 740,
                  zIndex: 2,
                }
              : { margin: '0 auto', width: '100%', maxWidth: 740 }),
        }}
      >
        {statusMarquee}
      </div>
    );

  // One recon line, painted here: the entry stores colours and values, never text, so a
  // language switch (or a rejoin in another language) re-renders every line instead of
  // freezing the wording the event happened in.
  const seatName = (color: PlayerColor): string => {
    const seat = view.players.find((p) => p.color === color);
    return (
      localizedBotName(t, seat?.displayName) ||
      localizedBotName(t, seat?.username) ||
      localizedColor(t, color).toLowerCase()
    );
  };
  const renderLog = (entry: LogEntry): string => {
    const victim = entry.victim ? localizedColor(t, entry.victim).toUpperCase() : '';
    switch (entry.kind) {
      case 'roll':
        return `${t('game.rolledValue', { value: entry.value ?? 0 })}${
          entry.bonus ? t('game.bonusSuffix') : ''
        }`;
      case 'thirdSixForfeit':
        return t('game.thirdSixForfeit', { name: seatName(entry.color) });
      case 'capturedPiece':
        return t('game.capturedPiece', { color: victim });
      case 'failcapturePiece':
        return t('game.failcapturePiece', { attacker: seatName(entry.color), victim });
      case 'wallBrokenBonusRoll':
        return t('game.wallBrokenBonusRoll', { attacker: seatName(entry.color), victim });
      case 'wallAttackFailed':
        return t('game.wallAttackFailed', { attacker: seatName(entry.color), victim });
      case 'bonusRollAgain':
        return t('game.bonusRollAgain');
      case 'wallBreakerSkipped':
        return t('game.wallBreakerSkipped', { name: seatName(entry.color) });
      case 'playerAborted':
        return t('game.playerAborted', { name: seatName(entry.color) });
    }
  };

  // ─── MODALS AND RENDER ───
  const gameModals = {
    t,
    activeMatch,
    navigate,
    isAbortModalOpen,
    setIsAbortModalOpen,
    endGame,
    setLastResult,
    setShowResultsModal,
    setActiveMatch,
    nameTarget,
    setNameTarget,
    friends,
    requests,
    friendsLoading,
    refreshFriends,
    setChatStatus,
    isControlsModalOpen,
    setIsControlsModalOpen,
    soundMuted,
    toggleSound,
    isSystemModalOpen,
    setIsSystemModalOpen,
    view,
    clashInput,
    clearClash,
    cardCaptureFx,
    showResultsModal,
    lastResult,
    isGuest,
    playAgainError,
    playAgain,
  };

  return (
    <>
      {/* CRT Monitor Overlay FX Container */}
      <div className={`${CRT_SCREEN} crt-screen ${crtEnabled ? 'relative' : ''}`} id="crtScreen">
        {/* Main Content Wrapper */}
        <div
          ref={fitRef}
          className={`${APP_WRAPPER} app-wrapper game-page game-fit`}
          style={
            {
              marginLeft: 'auto',
              marginRight: 'auto',
              maxWidth: 1440,
              width: '100%',
              '--game-header-h': `${fitHeights.header}px`,
              '--game-controls-h': `${fitHeights.controls}px`,
              '--game-actions-h': `${fitHeights.actions}px`,
              ...(fittedLayout
                ? {
                    // The CSS half of `fitChrome`'s 38 px: 8 px above and below.
                    paddingTop: 8,
                    paddingBottom: 8,
                    height: `${100 / fitZoom}dvh`,
                    maxHeight: `${100 / fitZoom}dvh`,
                    zoom: fitZoom,
                  }
                : {}),
            } as CSSProperties
          }
        >
          {/* Hero telemetry and badge bar: title, clock and code, then the turn pill,
              with any notice between them so it costs the card no height. The header's
              padding is the frame anchor, and the row floor spends slack between anchors. */}
          <GameHeader
            headerRef={headerRef}
            compactFit={compactFit}
            cornerBanner={cornerBanner}
            statusMarqueeBox={statusMarqueeBox}
            turnLabel={turnLabel}
            turnAccent={turnAccent}
            isMyTurn={isMyTurn}
            marqueeOverlaysPill={marqueeOverlaysPill}
            statusMarquee={statusMarquee}
            roomClosesLabel={roomClosesLabel}
            activeMatch={activeMatch}
            copyRoomCode={copyRoomCode}
            codeCopied={codeCopied}
            engineError={engineError}
            t={t}
          />

          {/* Main tactical grid: columns stretch to the row's height (20.4), so the
              board column sets the line and the left column's feed reaches its
              CONTROLS & SETTINGS row instead of ending above it. */}
          <main
            className="game-tactical-grid grid grid-cols-1 gap-4 xl:grid-cols-[285px_1fr_285px] xl:gap-[var(--game-gap)] 2xl:grid-cols-[310px_1fr_310px]"
            style={
              {
                alignItems: 'stretch',
                width: '100%',
                margin: '0 auto',
                '--game-gap': tabletLayout ? 'clamp(16px, 1.5vw, 20px)' : 'clamp(28px, 2vw, 40px)',
              } as CSSProperties
            }
          >
            {/* COLUMN 1: PILOT ROSTER // TACTICAL STATUS & SYSTEM CONTROL */}
            <div
              className="order-2 xl:order-none"
              // `minHeight: 0` lets the column be shorter than its content, which is what
              // hands the slack to the feed below rather than overrunning the grid (20.4).
              style={{ display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}
            >
              <PilotRoster
                t={t}
                view={view}
                activeMatch={activeMatch}
                effectiveTurn={effectiveTurn}
                visibleSeats={visibleSeats}
                showWallBreakerColumn={showWallBreakerColumn}
                rosterOverhang={rosterOverhang}
                localNames={localNames}
                user={user}
                isMySeat={isMySeat}
                seatAvatarName={seatAvatarName}
                toggleWallBreakArm={toggleWallBreakArm}
              />
              <GameChatPanel
                chatLines={chatLines}
                sendChatLine={sendChatLine}
                chatConnected={chatConnected}
                view={view}
                chatNameColor={chatNameColor}
                chatStatus={chatStatus}
                setChatStatus={setChatStatus}
                setNameTarget={setNameTarget}
                activeMatch={activeMatch}
                friends={friends}
                rosterOverhang={rosterOverhang}
              />
              {/* View Results Button below Pilot Roster */}
              {lastResult && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column' }}>
                  <button
                    className={RETRO_BTN}
                    onClick={() => {
                      retroAudio.playUiBeep(640, 0.06);
                      setShowResultsModal(true);
                    }}
                    style={{
                      width: '100%',
                      padding: '12px 0',
                      fontSize: '0.82rem',
                      fontFamily: 'var(--font-heading)',
                      letterSpacing: '1px',
                      background:
                        'linear-gradient(135deg, var(--accent-pink), var(--accent-purple))',
                      borderColor: 'var(--accent-pink)',
                      color: 'var(--text-main)',
                      boxShadow: '0 0 16px rgb(var(--accent-pink-rgb) / 0.4)',
                      borderRadius: 4,
                      justifyContent: 'center',
                    }}
                  >
                    ★ {t('results.viewResultsBtn', 'VIEW RESULTS')}
                  </button>
                </div>
              )}
            </div>

            <GameBoardColumn
              t={t}
              view={view}
              activeMatch={activeMatch}
              isGuest={isGuest}
              flashCard={flashCard}
              goalFx={goalFx}
              compactFit={compactFit}
              fittedLayout={fittedLayout}
              boardMaxWidth={boardMaxWidth}
              boardMarginRight={boardMarginRight}
              controlsRef={controlsRef}
              actionsRef={actionsRef}
              isGameEnded={isGameEnded}
              isRolling={isRolling}
              animatingPiece={animatingPiece}
              captureFx={captureFx}
              breakerArmed={breakerArmed}
              canSkipWallBreak={canSkipWallBreak}
              movePiece={movePiece}
              skipWallBreak={skipWallBreak}
              navigate={navigate}
              setIsControlsModalOpen={setIsControlsModalOpen}
              setIsAbortModalOpen={setIsAbortModalOpen}
              setIsSystemModalOpen={setIsSystemModalOpen}
              setLastResult={setLastResult}
              setShowResultsModal={setShowResultsModal}
              setActiveMatch={setActiveMatch}
            />
            <TacticalSidebar
              t={t}
              view={view}
              activeMatch={activeMatch}
              isMyTurn={isMyTurn}
              effectiveTurn={effectiveTurn}
              markReady={markReady}
              emitRule={emitRule}
              emitKeyShift={emitKeyShift}
              clashShiftCount={clashShiftCount}
              setClashShiftCount={setClashShiftCount}
              isOwnRoll={isOwnRoll}
              canRoll={canRoll}
              tapDie={tapDie}
              rollFace={rollFace}
              isRolling={isRolling}
              rollStart={rollStartRef.current ?? rollBeganAtRef.current}
              rollPlan={rollPlan}
              dieTapAt={dieTapAt}
              dieTapFlops={dieTapFlops}
              beginRoll={beginRoll}
              canOfferWallBreak={canOfferWallBreak}
              breakerArmed={breakerArmed}
              toggleWallBreakArm={toggleWallBreakArm}
              moveLogContainerRef={moveLogContainerRef}
              moveLogs={moveLogs}
              renderLog={renderLog}
            />
          </main>
        </div>
      </div>

      <GameModals {...gameModals} />
    </>
  );
}
