import type {
  GameState,
  PlayerColor,
  LegalMove,
  MovePieceOutput,
  PieceId,
  GameEvent,
  RoomRules,
  DepartureReason,
  ExitRecord,
} from './types';
import type { RedisGameStore } from './redis';
import { MoveValidator } from './move-validator';
import { applyMoveOutcome } from './turn';
import { advanceTurnInState } from './player-handler';
import {
  startReconnectGrace,
  restoreSeatOnReconnect,
  handlePlayerReady,
  expireReconnectGrace,
  departSeat,
} from './player-handler';
import type { LobbyManager } from './lobby';
import type { ClashManager } from './clash';
import { orderDefenderIds } from './clash';
import { ClashEngine } from './clash-engine';
import { pushLog } from './game-log';
import { createRng, randInt, seedFrom } from './rng';
import { IDLE_LOBBY_TIMEOUT_MS } from './timing';
import { buildRollPlan } from './roll-plan';
import type { RollPlan } from './__shared__/roll.types';
import type { Rng } from './rng';

// Room rules from the wire, turned into domain truth: only a literal `true` turns
// a rule on, so `"false"`, `1`, `{}` and an absent field all mean off. Without the
// strict check the string "false" would read as truthy in the match hash.
function normalizeRoomRules(raw: unknown): RoomRules {
  const input = (raw ?? {}) as Partial<RoomRules>;
  const clashEnabled = input.clashEnabled === true;
  return {
    clashEnabled,
    noSafeZones: input.noSafeZones === true,
    freeExit: input.freeExit === true,
    clashKeyShift: clampClashKeyShift(input.clashKeyShift, clashEnabled),
    // The attack animations: positive flag, independent of clash mode.
    captureFx: input.captureFx === true,
  };
}

// Clamp the key-shift count to 0, 1 or 2. Input is lax (string, float, array or
// boolean), and a room without clash mode can only hold 0. The Nest copy in
// `backend/src/match/room-rules.ts` must agree; the room-rules harness asserts it.
export function clampClashKeyShift(raw: unknown, clashEnabled: boolean): 0 | 1 | 2 {
  if (!clashEnabled) return 0;
  const n =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
        ? Number(raw)
        : NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.min(2, Math.max(0, Math.round(n))) as 0 | 1 | 2;
}

// The game engine core: roll/move handling, per-game operation locking,
// player lifecycle (disconnect/ready/exit), and event emission to the
// socket layer. Instantiated by socket/server.ts.
export class LudoEngine {
  // Redis-backed persistence for game states and move history.
  private store: RedisGameStore;
  private eventHandler?: (event: GameEvent) => void;
  private lobbyManager?: LobbyManager;
  // The room's idle clock (socket/idle-lobby.ts). Set by the socket layer; a
  // departure calls it so a freed seat restarts the lone-host window.
  private idleRefresher?: (gameId: string) => void;
  // Where a departure's record goes (socket/result-submitter.ts). Set by the socket
  // layer for the same reason as the two above: the engine decides who left and what
  // they had done, and only the socket layer holds a backend client.
  private exitSubmitter?: (gameId: string, records: ExitRecord[]) => void | Promise<void>;
  // Serializes one game's operations so roll/move/etc. never run on top of
  // each other (a bot acting at the same time as a human would otherwise
  // both load the same state and one move gets lost).
  private gameLocks = new Map<string, Promise<unknown>>();
  // Clash QTE: capture deferral, phase timers, recovery sweep, bot pressers.
  // ClashEngine owns the timers, the manager owns the clash record, and the
  // engine owns the lock the clash work runs under.
  private clashEngine: ClashEngine;
  // The only randomness source for a game. A harness can pass a fixed generator to make
  // the write path replayable; seeds are drawn from it, never reused as the die stream.
  private random: Rng;
  // Cosmetic entropy, kept apart from the die stream: swapping this generator must not
  // change one face, one legal move or one turn.
  private visualRandom: Rng;
  // The roll id is a live presentation identity, not persisted game state. It only has
  // to name one roll within this process so a late `dice_tapped` cannot branch another.
  private rollSequence = 0;

  constructor(
    store: RedisGameStore,
    clashManager: ClashManager,
    random: Rng = Math.random,
    visualRandom: Rng = Math.random,
  ) {
    this.store = store;
    this.random = random;
    this.visualRandom = visualRandom;
    this.clashEngine = new ClashEngine(
      store,
      clashManager,
      (e) => {
        this.emit(e);
      },
      (gameId, fn) => this.withGameLock(gameId, fn),
      random,
    );
  }

  setLobbyManager(lobbyManager: LobbyManager): void {
    this.lobbyManager = lobbyManager;
  }

  // The room's idle clock is armed by the socket layer's watcher; a departure can
  // start or restart it (a released seat leaves the host alone), so the engine asks
  // the watcher to re-evaluate instead of duplicating the timing here.
  setIdleRefresher(refresher: (gameId: string) => void): void {
    this.idleRefresher = refresher;
  }

  // Register where a departure's record is delivered. Called once, by the socket
  // layer, beside setIdleRefresher.
  setExitSubmitter(
    submitter: (gameId: string, records: ExitRecord[]) => void | Promise<void>,
  ): void {
    this.exitSubmitter = submitter;
  }

  // One seat's delivery flag, written only after a 2xx. Not under the game lock: the
  // submitter may already hold it, and a lost update only risks a duplicate POST,
  // which the row's unique index refuses.
  async markExitSubmitted(gameId: string, color: PlayerColor): Promise<void> {
    const state = await this.store.loadGameState(gameId);
    const seat = state?.players.find((p) => p.color === color);
    if (!state || !seat?.exitRecord) return;
    seat.exitRecord.submitted = true;
    await this.store.saveGameState(gameId, state);
  }

  // Register a callback for game lifecycle events. The engine detects them here,
  // so the socket layer must not detect game end or publish events on its own.
  onEvent(handler: (event: GameEvent) => void): void {
    this.eventHandler = handler;
  }

  private emit(event: GameEvent): void {
    this.eventHandler?.(event);
  }

  // Public wrapper for emitting engine events (used by socket handlers).
  emitEvent(event: GameEvent): void {
    this.emit(event);
  }

  // Serialize a mutating operation per game: the next operation for a game
  // only starts after the previous one resolved (or rejected) against Redis.
  private withGameLock<T>(gameId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.gameLocks.get(gameId) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    this.gameLocks.set(
      gameId,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  }

  async getGameState(gameId: string): Promise<GameState | null> {
    return await this.store.loadGameState(gameId);
  }

  // Roll dice for the current player.
  // Sets turnPhase to WAITING_FOR_MOVE and stores pendingLegalMoves and pendingDiceValue.
  // Handles zero legal moves by advancing turn automatically (with bonus roll on 6).
  async rollDice(
    gameId: string,
  ): Promise<{ value: number; legalMoves: LegalMove[]; bonusRoll: boolean; roll: RollPlan }> {
    return this.withGameLock(gameId, async () => {
      const state = await this.store.loadGameState(gameId);
      if (state?.status !== 'active') {
        throw new Error('Game not active');
      }

      // Only allow roll during WAITING_FOR_ROLL phase
      if (state.turnPhase !== 'WAITING_FOR_ROLL' && state.turnPhase !== undefined) {
        throw new Error('Invalid turn phase: expected WAITING_FOR_ROLL');
      }

      const currentPlayer = state.players.find((p) => p.color === state.currentTurn);
      if (!currentPlayer || currentPlayer.status === 'exited') {
        throw new Error('Current player has exited');
      }

      // Frozen for a disconnect grace window: no rolls until the paused seat
      // reconnects or is pruned.
      if (state.paused) {
        throw new Error('Game is paused: waiting for player to reconnect');
      }

      // Result-card freeze: the clash resolved and the client is showing the
      // outcome, so no roll may land on top of it.
      if (state.resultCardUntil && Date.now() < state.resultCardUntil) {
        throw new Error('Clash result in progress : wait for the card to clear');
      }

      // One entropy draw from the engine's source seeds this roll's own stream, so
      // the die stays isolated from every other draw in the process (keys, jitter,
      // decorators) exactly as it was when it seeded from Math.random().
      const rand = createRng(seedFrom(this.random));
      // Single draw from the seeded stream → every face 1..6 is exactly 1/6 (fair
      // die, max entropy ~2.585 bits). No averaging, no middle-face bias.
      const diceValue = randInt(rand, 1, 6);

      // The plan is drawn before the outcome branches, from its own generator, so every
      // `dice_rolled` path (normal, no-move, third-six forfeit) carries the same roll
      // identity and act plan. It cannot change the face the game RNG already chose.
      const roll = this.makeRollPlan(gameId, state, currentPlayer.isBot === true);

      currentPlayer.hasRolled = true;
      // The seat's die face, stamped by the true roller. A forfeit advances the turn
      // below, so a rejoining client could not read the roller off currentTurn.
      currentPlayer.lastRoll = diceValue;
      // Per-player 6-streak (classic rule): every 6 grants a bonus roll; the
      // third consecutive 6 forfeits the turn. Lives on PlayerMeta so it
      // resets on turn advance.
      currentPlayer.consecutiveSixes = diceValue === 6 ? currentPlayer.consecutiveSixes + 1 : 0;

      if (diceValue === 6) {
        if (currentPlayer.consecutiveSixes >= 3) {
          currentPlayer.consecutiveSixes = 0;
          // The forfeit is the only sixes tally a row prints: three in a row is a
          // fact about the turn, where the raw face count is noise the profile no
          // longer shows. Counted here, at the only place the rule can fire.
          currentPlayer.stats.threeSixes = (currentPlayer.stats.threeSixes ?? 0) + 1;
          currentPlayer.bonusRoll = false;
          state.turnPhase = 'WAITING_FOR_ROLL';
          state.pendingLegalMoves = [];
          state.pendingDiceValue = undefined;
          state.pendingIsFirstRoll = undefined;
          advanceTurnInState(state);
          // The forfeit IS the line: the roll itself is not logged on this path, which
          // is what the panel showed before the log moved server-side.
          const rollLog = pushLog(state, { kind: 'thirdSixForfeit', color: currentPlayer.color });
          await this.store.saveGameState(gameId, state);
          this.emit({
            type: 'dice_rolled',
            gameId,
            color: currentPlayer.color,
            value: diceValue,
            legalMoves: [],
            bonusRoll: false,
            currentTurn: state.currentTurn,
            forfeited: true,
            log: [rollLog],
            roll,
          });
          return { value: diceValue, legalMoves: [], bonusRoll: false, roll };
        }
      }

      const sixBonus = diceValue === 6;
      currentPlayer.bonusRoll = sixBonus;

      const legalMoves = MoveValidator.getLegalMoves(state, state.currentTurn, diceValue);

      // Store authoritative dice value so movePiece() doesn't need to recompute it
      state.pendingDiceValue = diceValue;

      if (legalMoves.length === 0) {
        // No legal moves: auto-advance turn (with bonus roll only on a first-roll 6)
        state.pendingLegalMoves = [];
        if (sixBonus) {
          state.turnPhase = 'WAITING_FOR_ROLL';
        } else {
          state.turnPhase = 'WAITING_FOR_ROLL';
          advanceTurnInState(state);
        }
        const rollLog = pushLog(state, {
          kind: 'roll',
          color: currentPlayer.color,
          value: diceValue,
          bonus: sixBonus,
        });
        await this.store.saveGameState(gameId, state);
        this.emit({
          type: 'dice_rolled',
          gameId,
          color: currentPlayer.color,
          value: diceValue,
          legalMoves: [],
          bonusRoll: sixBonus,
          currentTurn: state.currentTurn,
          log: [rollLog],
          roll,
        });
        return { value: diceValue, legalMoves: [], bonusRoll: sixBonus, roll };
      }

      // Set turn phase and store pending legal moves (server-authoritative)
      state.turnPhase = 'WAITING_FOR_MOVE';
      state.pendingLegalMoves = legalMoves;

      const rollLog = pushLog(state, {
        kind: 'roll',
        color: currentPlayer.color,
        value: diceValue,
        bonus: sixBonus,
      });
      await this.store.saveGameState(gameId, state);

      this.emit({
        type: 'dice_rolled',
        gameId,
        color: currentPlayer.color,
        value: diceValue,
        legalMoves,
        bonusRoll: sixBonus,
        currentTurn: state.currentTurn,
        log: [rollLog],
        roll,
      });
      return { value: diceValue, legalMoves, bonusRoll: sixBonus, roll };
    });
  }

  // One roll's presentation identity. `moveCounter` puts the roll in the game's own
  // timeline; the process sequence makes two frames from the same millisecond distinct.
  private makeRollPlan(gameId: string, state: GameState, isBot: boolean): RollPlan {
    const id = `${gameId}:${state.moveCounter}:${++this.rollSequence}`;
    return buildRollPlan(id, isBot ? 'pveBot' : 'human', this.visualRandom);
  }

  // Move a piece: validate against pendingLegalMoves (server-authoritative) and
  // apply the stored pendingDiceValue. `to` names which move of that piece and is
  // optional, since a piece never has two moves to the same square.
  async movePiece(gameId: string, pieceId: PieceId, to?: number): Promise<MovePieceOutput> {
    return this.withGameLock(gameId, async () => {
      const state = await this.store.loadGameState(gameId);
      if (state?.status !== 'active') {
        throw new Error('Game not active');
      }

      // Paused for a disconnect grace window: no moves either. The paused seat
      // keeps its pending dice/moves; a reconnect resumes exactly here.
      if (state.paused) {
        throw new Error('Game is paused: waiting for player to reconnect');
      }

      // Result-card freeze: same rule as rollDice, the move waits for the card.
      if (state.resultCardUntil && Date.now() < state.resultCardUntil) {
        throw new Error('Clash result in progress : wait for the card to clear');
      }

      // Validate: must be in WAITING_FOR_MOVE phase
      if (state.turnPhase !== 'WAITING_FOR_MOVE') {
        throw new Error('Invalid turn phase: expected WAITING_FOR_MOVE');
      }

      // pieceId (+ `to`, when the client names one) must be in pendingLegalMoves, a
      // snapshot taken at roll time: a disconnect between roll and move is rejected
      // here, and the capture is not re-derived.
      const pendingMove = state.pendingLegalMoves.find(
        (m) => m.pieceId === pieceId && (to === undefined || m.to === to),
      );
      if (!pendingMove) {
        throw new Error('Invalid move: piece not in legal moves');
      }

      // Use the server-authoritative dice value
      const diceValue = state.pendingDiceValue;
      if (diceValue === undefined) {
        throw new Error('No pending dice value : roll first');
      }

      const moverColor = state.pieces.find((p) => p.id === pieceId)?.color;
      // Captured before the move resolves: a turn advance clears every seat's arm switch, so
      // this is what tells the HUD below whether it needs a fresh players[] frame.
      const moverWasArmed =
        state.players.find((p) => p.color === moverColor)?.wallBreakerArmed === true;

      // A Wall Breaker move pays its token here, inside the game lock and once: the
      // pending move is cleared below, so a replay finds nothing and cannot spend a
      // second token. The debit is the attempt; a lost chain keeps the token spent.
      if (pendingMove.spendsWallBreakerToken) {
        const mover = state.players.find((p) => p.color === moverColor);
        // The arm switch is the player's consent and the engine enforces it here: the
        // move list carries every priced landing whatever the switch says, so an
        // unarmed attempt is refused instead of spending a token.
        if (mover?.wallBreakerArmed !== true) {
          throw new Error('Wall Breaker is not armed');
        }
        if (!mover || (mover.wallBreakerTokens ?? 0) <= 0) {
          throw new Error('No Wall Breaker token in hand');
        }
        mover.wallBreakerTokens = Math.max(0, (mover.wallBreakerTokens ?? 0) - 1);
        // An empty hand cannot be armed (setWallBreakerArmed refuses it), so the switch does not
        // survive the spend: without this, a seat that KEEPS the turn (a capture re-rolls)
        // would show ARMED beside a hand of zero until some later turn change cleared it.
        if ((mover.wallBreakerTokens ?? 0) <= 0) delete mover.wallBreakerArmed;
      }

      // Clash gate: a capture is deferred to the QTE and applied only once that
      // resolves, so no piece moves yet.
      if (state.clashMode && pendingMove.isCapture) {
        // The defenders of the landing square, the only square a move fights. The
        // square is found by shared track position and ordered by piece id, so the
        // order survives a rebuild and two runs fight the same way.
        const defenderIds = orderDefenderIds(
          MoveValidator.findPiecesAtPosition(state, moverColor, pendingMove.to),
        );
        // A landing square that stood 2 or more defenders is a wall, and winning
        // its chain credits the attacker once (achTearDownThisWall): a landing on a
        // 2-stack is 1, a lone defender is 0.
        const wallBattles = defenderIds.length >= 2 ? 1 : 0;
        // No defender behind the move (home/goal): fall through to a normal move.
        const defenderPiece = state.pieces.find((p) => p.id === defenderIds[0]);
        if (defenderPiece) {
          const defenderColor = defenderPiece.color;
          const totalRounds = defenderIds.length;

          state.pendingCapture = {
            pieceId,
            from: pendingMove.from,
            to: pendingMove.to,
            diceValue,
            attacker: moverColor,
            defender: defenderColor,
            capturedPieceIds: defenderIds,
            enteredHome: pendingMove.isHomeEntry,
            // Round 1 of R, with the ledger the chain advances on every win.
            round: 1,
            totalRounds,
            remainingDefenderIds: [...defenderIds],
            beatenDefenderIds: [],
            wallBattles,
          };
          state.pendingLegalMoves = [];
          state.pendingDiceValue = undefined;
          state.pendingIsFirstRoll = undefined;
          await this.store.saveGameState(gameId, state);

          const attackerIsBot = state.players.find((p) => p.color === moverColor)?.isBot ?? false;
          const defenderIsBot =
            state.players.find((p) => p.color === defenderColor)?.isBot ?? false;

          await this.clashEngine.startClash(
            gameId,
            moverColor,
            defenderColor,
            attackerIsBot,
            defenderIsBot,
            {
              round: 1,
              totalRounds,
              defenderPieceId: defenderIds[0],
              remainingDefenderIds: [...defenderIds],
            },
          );

          // Deferred: no piece_moved yet, the clash outcome emits it afterwards.
          return {
            result: {
              ply: state.moveCounter + 1,
              color: moverColor,
              diceValue,
              pieceId,
              from: pendingMove.from,
              path: [],
              to: pendingMove.to,
              captured: true,
              capturedPieceIds: [],
              enteredHome: pendingMove.isHomeEntry,
              reachedGoal: pendingMove.isGoalEntry,
              bonusRoll: false,
            },
            state,
          };
        }
      }

      // Execute move via MoveValidator (pure game logic)
      const result = MoveValidator.executeMove(state, pendingMove, diceValue);

      // Sync frontend-compatible piece fields
      const movedPiece = state.pieces.find((p) => p.id === pieceId);
      if (movedPiece) {
        movedPiece.isInGoal = result.to === 57;
        movedPiece.isInBase = result.to <= 0;
      }
      if (result.captured && result.capturedPieceIds) {
        for (const id of result.capturedPieceIds) {
          const capturedPiece = state.pieces.find((p) => p.id === id);
          if (capturedPiece) {
            capturedPiece.isInGoal = false;
            capturedPiece.isInBase = true;
          }
        }
      }

      // Apply the outcome: sync pieces, count the move, check the win, update stats and
      // hand off the turn. Returns the winner if finished; `log` rides the same frame.
      const { winner, log } = applyMoveOutcome(state, result, diceValue, true);

      await this.store.saveGameState(gameId, state);

      // `currentTurn` is the seat holding the turn after this outcome, including a bonus
      // roll or a win, so no client predicts it from the rotation.
      this.emit({ type: 'piece_moved', gameId, result, currentTurn: state.currentTurn, log });
      // A token spend or any turn change sends a full-state frame: the count and the
      // arm switch ride players[], and a stale frame would show a token or an arm the
      // seat no longer holds.
      if (pendingMove.spendsWallBreakerToken || moverWasArmed) {
        this.emit({ type: 'state_update', gameId, state });
      }
      if (winner) {
        this.emit({ type: 'game_ended', gameId, winner, resultDetail: 'four_pieces' });
      }

      return { result, state };
    });
  }

  // Skip on a held turn: every offered move is token-priced, so the seat spends a
  // token or forfeits the turn and keeps it. A pass, not a re-roll: the dice are
  // spent and the turn advances.
  async skipArmedWallBreak(gameId: string): Promise<void> {
    return this.withGameLock(gameId, async () => {
      const state = await this.store.loadGameState(gameId);
      if (state?.status !== 'active') {
        throw new Error('Game not active');
      }
      if (state.paused) {
        throw new Error('Game is paused: waiting for player to reconnect');
      }
      if (state.turnPhase !== 'WAITING_FOR_MOVE') {
        throw new Error('Invalid turn phase: expected WAITING_FOR_MOVE');
      }
      // Skip is valid only when every pending move is token-priced; with an ordinary
      // move available it is refused. A 6 is no exception: an on-board piece can still
      // have a wall as its only destination.
      const priced = state.pendingLegalMoves.filter((m) => m.spendsWallBreakerToken);
      if (priced.length === 0 || priced.length !== state.pendingLegalMoves.length) {
        throw new Error('Nothing to skip: an ordinary move is available');
      }

      state.pendingLegalMoves = [];
      state.pendingDiceValue = undefined;
      state.pendingIsFirstRoll = undefined;
      state.turnPhase = 'WAITING_FOR_ROLL';
      // Named before the hand-off: the line is about the seat that passed, and
      // currentTurn is the seat taking over from here.
      const skipper = state.currentTurn;
      advanceTurnInState(state);
      const skippedLog = pushLog(state, { kind: 'wallBreakerSkipped', color: skipper });
      await this.store.saveGameState(gameId, state);
      this.emit({
        type: 'turn_skipped',
        gameId,
        currentTurn: state.currentTurn,
        log: [skippedLog],
      });
      // The pass cleared every seat's arm switch (advanceTurnInState), so a full-state frame
      // follows the turn_skipped: without it the passing seat's roster cell would keep
      // showing ARMED from the arm frame it sent before the pass.
      this.emit({ type: 'state_update', gameId, state });
    });
  }

  // Wall Breaker arm switch: clash mode grants the chance to break a wall and this
  // is the seat's decision to take it. Refused with an empty hand or out of turn,
  // cleared when the turn moves on, and refused without clash mode.
  async setWallBreakerArmed(gameId: string, color: PlayerColor, armed: boolean): Promise<void> {
    return this.withGameLock(gameId, async () => {
      const state = await this.store.loadGameState(gameId);
      if (state?.status !== 'active') {
        throw new Error('Game not active');
      }
      if (state.clashMode !== true) {
        throw new Error('No Wall Breaker mode in this room');
      }
      if (state.currentTurn !== color) {
        throw new Error('Not your turn');
      }
      const meta = state.players.find((p) => p.color === color);
      if (!meta) {
        throw new Error('No such seat');
      }
      if (armed && (meta.wallBreakerTokens ?? 0) <= 0) {
        throw new Error('No Wall Breaker token to arm');
      }
      if (armed) meta.wallBreakerArmed = true;
      else delete meta.wallBreakerArmed;
      // No recompute: the move list is the same armed or not; this switch only decides
      // whether the engine accepts a landing. The frame below tells each client to
      // reveal or hide the priced moves it already holds.
      await this.store.saveGameState(gameId, state);
      // The switch and the hand ride players[], so a full-state frame is what
      // refreshes every client's token column.
      this.emit({ type: 'state_update', gameId, state });
    });
  }

  // Clash orchestration facades: the logic lives in ClashEngine (clash-engine.ts).

  // Boot-time clash recovery: re-arm the persisted QTE phase timers and sweep
  // every 5s for orphaned or stalled clashes. Called once by socket/server.ts
  // alongside the engine's other wake-pass recovery.
  startClashRecoverySweep(): void {
    this.clashEngine.startRecoverySweep();
  }

  // A clash press from either side (locked inside ClashEngine). Returns the
  // side's new press total; 0 means the press was rejected.
  async recordClashPress(
    gameId: string,
    color: PlayerColor,
    key?: string,
    isBot = false,
    count = 1,
  ): Promise<number> {
    return this.clashEngine.recordClashPress(gameId, color, key, isBot, count);
  }

  // The result-card release handshake: a client's forecast for the card it is
  // showing. Clamped and minimum-only inside ClashEngine, and accepted only from a
  // user that owns a seat in that card. True when the release frame was emitted.
  async holdClashCard(
    gameId: string,
    userId: string,
    cardId: string,
    holdMs: number,
  ): Promise<boolean> {
    return this.clashEngine.holdCard(gameId, userId, cardId, holdMs);
  }

  // Drop this game's clash timers and its result-card handshake. The socket layer calls it
  // when the room goes, because a card nobody reports (hotseat or bots) is remembered on the
  // shared engine and nothing else would ever clear that entry (32.8).
  forgetClash(gameId: string): void {
    this.clashEngine.forget(gameId);
  }

  // Settle a mid-clash disconnect by meters, tie to the attacker. In a chain a win
  // continues and a loss repels. `goneColor` may not win the round it abandoned, so that
  // result is dropped; the sweep and timeout pass no colour and keep the plain tie rule.
  async resolveClashOnDisconnect(gameId: string, goneColor?: PlayerColor): Promise<void> {
    const state = await this.store.loadGameState(gameId);
    if (!state?.clash) return;
    const clash = state.clash;
    let winner = clash.attackerPresses >= clash.defenderPresses ? clash.attacker : clash.defender;
    if (goneColor && winner === goneColor) {
      winner = clash.attacker === goneColor ? clash.defender : clash.attacker;
    }
    await this.clashEngine.resolveClashOutcome(gameId, winner);
  }

  // Player lifecycle handlers (delegated to player-handler.ts). The window's timer
  // lives here so it can re-enter under the game lock: a timer that called the module
  // directly would be the one departure path able to interleave with a turn.
  async startReconnectGrace(
    gameId: string,
    color: PlayerColor,
    notifyAbort?: (gameId: string) => void,
  ): Promise<void> {
    return this.withGameLock(gameId, () =>
      startReconnectGrace(
        this.store,
        (e) => {
          this.emit(e);
        },
        gameId,
        color,
        () => {
          void this.expireReconnectGrace(gameId, color, notifyAbort).catch((error: unknown) => {
            console.error(
              `Failed to settle the reconnect window of ${color} in ${gameId}:`,
              error instanceof Error ? error.message : error,
            );
          });
        },
      ),
    );
  }

  // Settle one expired window (the wake pass replays this after a restart).
  async expireReconnectGrace(
    gameId: string,
    color: PlayerColor,
    notifyAbort?: (gameId: string) => void,
  ): Promise<{ closed: boolean }> {
    const result = await this.withGameLock(gameId, () =>
      expireReconnectGrace(
        this.store,
        (e) => {
          this.emit(e);
        },
        gameId,
        color,
        notifyAbort,
        // A live game's expiry is a departure that keeps the room going: the row is
        // posted from the record the seat now holds.
        (id, records) => this.exitSubmitter?.(id, records),
      ),
    );
    await this.settleRoom(gameId);
    return result;
  }

  // Re-arm a window that is still open: its deadline survived a restart in the game
  // state, but the process timer did not. The expiry re-reads the stamp, so an early
  // fire is a no-op rather than a prune.
  rearmReconnectGrace(
    gameId: string,
    color: PlayerColor,
    delayMs: number,
    notifyAbort?: (gameId: string) => void,
  ): void {
    setTimeout(
      () => {
        void this.expireReconnectGrace(gameId, color, notifyAbort).catch((error: unknown) => {
          console.error(
            `Failed to resume the reconnect window of ${color} in ${gameId}:`,
            error instanceof Error ? error.message : error,
          );
        });
      },
      Math.max(0, delayMs),
    );
  }

  // Returns true only when the seat was genuinely restored (see
  // player-handler.ts) : false means the grace window outlived the seat, so the
  // caller must reject the join rather than revive a seat with no pieces.
  async restoreSeatOnReconnect(
    gameId: string,
    color: PlayerColor,
    displayName?: string,
  ): Promise<boolean> {
    const revived = await this.withGameLock(gameId, () =>
      restoreSeatOnReconnect(this.store, gameId, color, displayName),
    );
    // A chain resumes on the seat that dropped: the reconnect starts the round the
    // pause interrupted. Called after the lock above releases, since startNextRound
    // takes it and a re-entrant lock would deadlock.
    if (revived) {
      await this.clashEngine.startNextRound(gameId);
    }
    return revived;
  }

  async handlePlayerReady(gameId: string, color: PlayerColor): Promise<void> {
    await this.withGameLock(gameId, () =>
      handlePlayerReady(
        this.store,
        (e) => {
          this.emit(e);
        },
        gameId,
        color,
      ),
    );
    await this.emitLobbyUpdate(gameId);
  }

  // The one way into the departure funnel under the game lock: a grace window
  // replay passes 'timeout', a sign-out's `match:abandon` passes 'leave', and an
  // Abort or End Game passes 'end_game'. Every departure lands here, so one cannot
  // interleave with a join, a turn or a concurrent departure for the same game.
  async departSeat(
    gameId: string,
    color: PlayerColor,
    reason: DepartureReason,
    notifyAbort?: (gameId: string) => void,
  ): Promise<{ closed: boolean }> {
    const result = await this.withGameLock(gameId, () =>
      departSeat(
        this.store,
        (e) => {
          this.emit(e);
        },
        gameId,
        color,
        reason,
        notifyAbort,
        // A room that closed has already written every seat it held (R25), and this
        // seat is one of them; only a room that survives posts here.
        (id, records) => this.exitSubmitter?.(id, records),
      ),
    );
    await this.settleRoom(gameId);
    return result;
  }

  // What every departure leaves behind: a waiting room's roster is a derived view
  // of the seats, and a released seat has to start the lone-host clock, so the room
  // is re-read once here instead of by each caller.
  private async settleRoom(gameId: string): Promise<void> {
    const state = await this.store.loadGameState(gameId);
    if (state?.status === 'waiting') await this.emitLobbyUpdate(gameId);
    if (state) this.idleRefresher?.(gameId);
  }

  // Host-only live update of the room rules. Normalized here, at the boundary where a
  // payload becomes state. LobbyManager mirrors the result and the broadcast carries
  // what was persisted, not what the caller asked for.
  async handleUpdateModifiers(gameId: string, userId: string, raw: unknown): Promise<void> {
    if (!this.lobbyManager) {
      throw new Error('Lobby manager not initialized');
    }
    const rules = normalizeRoomRules(raw);
    await this.withGameLock(gameId, () => this.lobbyManager.updateModifiers(gameId, userId, rules));
    await this.emitModifiersUpdate(gameId);
  }

  // Broadcast the room's current rules (one object, all five) to the room. Read
  // back out of the state, never echoed from the caller: the clients mirror the
  // room itself, so a stored value and a broadcast value cannot disagree.
  async emitModifiersUpdate(gameId: string): Promise<void> {
    const state = await this.store.loadGameState(gameId);
    if (!state) return;
    this.emit({
      type: 'modifiers_updated',
      gameId,
      clashEnabled: state.clashMode,
      noSafeZones: state.noSafeZones,
      freeExit: state.freeExit,
      clashKeyShift: state.clashKeyShift,
      captureFx: state.captureFx,
    });
  }

  // Broadcast the waiting-room roster so every client's lobby stays in sync
  // after ready-toggles, color swaps, or joins. socket-handlers.ts calls
  // this after join_game. `hostId` rides along because the room's host is a fact
  // about the room, not about a seat: the board points its Abort at the host route
  // with it, and the rules panel is host-only for the same reason. `closesAt` rides
  // along for the same kind of reason: a client that joins or reloads mid-window
  // needs the deadline the room already holds, not the next change to it.
  async emitLobbyUpdate(gameId: string): Promise<void> {
    const state = await this.store.loadGameState(gameId);
    if (!state) return;
    const match = await this.store.getMatchData(gameId);
    const idleSince = match?.idleSince ? parseInt(match.idleSince, 10) : undefined;
    const players = state.players
      .filter((p) => p.status !== 'inactive')
      .map((p) => ({
        userId: p.userId ?? '',
        username: p.username,
        hasAvatarPhoto: p.hasAvatarPhoto ?? false,
        avatarStyle: p.avatarStyle ?? '',
        color: p.color,
        ready: state.readyPlayers.includes(p.color),
      }));
    this.emit({
      type: 'lobby_update',
      gameId,
      hostId: match?.hostId,
      closesAt: idleSince === undefined ? undefined : idleSince + IDLE_LOBBY_TIMEOUT_MS,
      players,
    });
  }
}
