import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type { ClashPhase, GameState, PlayerColor, LegalMove, MoveResult } from './game/types';
import type { RollPlan } from './__shared__/roll.types';
import type { ChatCardLine } from './components/chatCardTypes';

// The room rules travel as ONE object in both directions (create body and
// `update_modifiers` / `modifiers_updated`): a fifth rule is a field, not a fifth
// positional boolean. See the room-rule payload design note in todo.md.
export type RoomRules = {
  clashEnabled: boolean;
  noSafeZones: boolean;
  freeExit: boolean;
  // 0 off, 1 or 2 switches of the required letter per clash; the engine forces 0
  // whenever clash mode is off, and echoes back what it stored.
  clashKeyShift: 0 | 1 | 2;
  // The attack animations: a positive flag, ON only when the host turns it on,
  // independent of clash mode. Same one-object shape, a fifth field not a fifth
  // positional boolean.
  captureFx: boolean;
};

// The clash frames the engine emits. The chain fields (round / totalRounds /
// remainingDefenderIds / defenderPieceId / continues) are declared OPTIONAL now
// so a single-defender clash and a chain round share one signature.
export type ClashStartEvent = {
  attackerKey: string;
  defenderKey: string;
  // Key-shift schedule: one letter per side plus one per switch, and the absolute
  // instants the letters change. The frame always carries one entry per side per
  // switch, even on a room with the mutator off (one entry, no switchAt).
  attackerKeys: string[];
  defenderKeys: string[];
  // The ordered 2x2 pads the touch path paints, one per schedule entry.
  attackerPads: string[][];
  defenderPads: string[][];
  switchAt: number[];
  keyShift: 0 | 1 | 2;
  // The engine clock when the frame was built, for the overlay's clock offset. Not
  // persisted with the clash: it is a transport detail of this frame.
  serverNow: number;
  target: number;
  duration: number;
  attacker: PlayerColor;
  defender: PlayerColor;
  phase: ClashPhase;
  startAt: number;
  announceDeadline: number;
  countdownDeadline: number;
  pressDeadline: number;
  attackerPresses: number;
  defenderPresses: number;
  round?: number;
  totalRounds?: number;
  defenderPieceId?: string;
  remainingDefenderIds?: string[];
};

export type ServerEvents = {
  game_joined: (state: GameState) => void;
  dice_rolled: (e: {
    value: number;
    legalMoves: LegalMove[];
    bonusRoll: boolean;
    currentTurn: PlayerColor;
    forfeited?: boolean;
    // The authoritative plan for this roll. Every client plays this one; the value,
    // legal moves and turn remain the engine's alone.
    roll: RollPlan;
  }) => void;
  // The settled move. `currentTurn` is the seat the engine left holding the turn (it has already
  // advanced it, kept it on a bonus roll, or left it on the winner), so the reducer takes that seat
  // instead of predicting one.
  piece_moved: (e: MoveResult & { currentTurn?: PlayerColor }) => void;
  // A held turn passed by Skip: no piece moved, the turn advanced, and the engine
  // names the seat that takes over.
  turn_skipped: (e: { gameId: string; currentTurn: PlayerColor }) => void;
  clash_start: (e: ClashStartEvent) => void;
  clash_phase: (e: { phase: ClashPhase; countdownDeadline: number; pressDeadline: number }) => void;
  clash_press: (e: { color: PlayerColor; presses: number }) => void;
  // The roller caught their spinning die. The payload names the roll and carries the
  // roller's absolute accepted flop count, so every watcher applies the same branch.
  dice_tapped: (e: {
    color: PlayerColor;
    rollId: string;
    elapsedMs: number;
    flops: number;
  }) => void;
  clash_result: (e: {
    cardId?: string;
    winner: PlayerColor;
    loser: PlayerColor;
    winnerPresses: number;
    loserPresses: number;
    round?: number;
    totalRounds?: number;
    resultCardUntil?: number;
    continues?: boolean;
    defenderPieceId?: string;
    remainingDefenderIds?: string[];
  }) => void;
  // The result card's hold: every participating client reported how long its card
  // runs, so the engine fixed the freeze at the shortened deadline. The card itself
  // stays the client's own presentation clock.
  clash_card_released: (e: { gameId: string; resultCardUntil: number }) => void;
  game_started: (e: { gameId: string }) => void;
  game_ended: (e: { winner: PlayerColor; resultDetail: string }) => void;
  player_exited: (e: { color: PlayerColor }) => void;
  player_aborted: (e: { color: PlayerColor; username: string }) => void;
  player_disconnected: (e: { color: PlayerColor }) => void;
  player_reconnected: (e: { color: PlayerColor; displayName?: string }) => void;
  // Sent to a single socket whose join was refused because the grace window had
  // already expired: the seat is gone for good, so that client must leave.
  seat_expired: (e: { gameId: string; color: PlayerColor }) => void;
  lobby_update: (e: {
    hostId?: string;
    closesAt?: number;
    players: Array<{ username: string; color: PlayerColor; ready: boolean }>;
  }) => void;
  // The room's own closing deadline, published while a waiting room is below
  // quorum (its idle window). null clears it: the room filled up, started or closed.
  room_closing: (e: { gameId: string; closesAt: number | null }) => void;
  game_timeout: () => void;
  game_expired: () => void;
  state_update: (payload: GameState) => void;
  // Host flipped the room rules while the room is still waiting. Carries what
  // the engine actually persisted, not what the caller asked for.
  modifiers_updated: (e: RoomRules) => void;
  // The room's channel (M3). `chat:message` is one live line, `chat:history` the transcript pushed
  // to this socket right after `game_joined`, already filtered by the engine for this seat.
  'chat:message': (e: { line: ChatCardLine }) => void;
  'chat:history': (e: { lines: ChatCardLine[] }) => void;
  error: (msg: string) => void;
};

export type ClientEvents = {
  join_game: (gameId: string, color: PlayerColor, userId?: string, displayName?: string) => void;
  roll_dice: () => void;
  // The die was caught mid-spin. The payload names the roll and the absolute flop count
  // the fit rule accepted; a cosmetic relay, with no ack and no state change.
  dice_tapped: (e: { rollId: string; elapsedMs: number; flops: number }) => void;
  move_piece: (pieceId: string) => void;
  // Decline the armed Wall Breaker exit that is holding the turn: the token
  // stays in hand, the dice are spent and the turn passes.
  skip_wall_breaker: () => void;
  // One press of this player's clash key. The server proves ownership and
  // applies the press cap; a decoy (touch pad) press is discarded there.
  clash_input: (key: string, count?: number) => void;
  // The Wall Breaker arm switch (clash mode only). The engine owns the flag:
  // armed means this seat may break a wall this turn, and every wall landing
  // spends one token.
  arm_wall_breaker: (armed: boolean) => void;
  // The result-card release handshake: how long this client's own card will run
  // (its forecast, not a state change). `cardId` is the id the engine put on the
  // `clash_result` frame this receipt belongs to.
  clash_card_hold: (cardId: string, holdMs: number) => void;
  player_ready: () => void;
  update_modifiers: (rules: RoomRules) => void;
  // One line to the room's channel. The ack says whether it went and, if not, why,
  // so the composer never has to guess after a silent drop.
  'chat:send': (
    text: string,
    ack: (reply: { ok: true } | { ok: false; error: string }) => void,
  ) => void;
  leave_game: () => void;
  end_game: () => void;
};

// The reconnect budget, sized against the seat, not the transport (R22).
export const RECONNECTION_ATTEMPTS = 16;
export const RECONNECTION_DELAY_MS = 2000;
export const RECONNECTION_DELAY_MAX_MS = 3000;

// Always connects to the page's own origin: nginx (or, in dev, the Vite
// proxy) forwards /socket.io/ to the engine, so the browser never needs to
// know its real hostname/port. See nginx/conf/nginx.conf and vite.config.ts.
export function connectSocket(token: string): Socket<ServerEvents, ClientEvents> {
  return io(window.location.origin, {
    auth: { token },
    transports: ['websocket'],
    reconnectionAttempts: RECONNECTION_ATTEMPTS,
    reconnectionDelay: RECONNECTION_DELAY_MS,
    reconnectionDelayMax: RECONNECTION_DELAY_MAX_MS,
    // Fixed delays on purpose: the default ±50% jitter would scatter the attempt
    // that has to land inside the seat's window.
    randomizationFactor: 0,
  });
}
