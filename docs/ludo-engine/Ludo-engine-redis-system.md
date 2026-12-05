# Ludo Engine Redis Infrastructure

This document describes Redis persistence, pub/sub and the engine key layout.

## Table of Contents

- [Overview](#overview): Redis client setup and game state persistence
- [Files](#files): Every source file and its role
- [Key Types / Interfaces](#key-types--interfaces): Redis key patterns and data structures
- [Core Logic / Flow](#core-logic--flow): Mermaid sequence diagrams for state persistence and pub/sub
- [What Redis Spawns Per Game Session](#what-redis-spawns-per-game-session): The 2 keys created per game
- [How the Engine Handles Multiple Bots](#how-the-engine-handles-multiple-bots): Cached per-color bot instances + server-driven turns
- [Piece-Level State](#piece-level-state-why-no-board-is-ever-built): Why no board is ever built (incl. memory footprint + grid comparison)
- [Data Structures](#data-structures): Redis key patterns and value formats
- [The game log](#the-game-log): `state.log` + `players[].lastRoll`: the recon panel's server-side record
- [Dependencies](#dependencies): External dependencies


---
---


## Overview

The Redis Infrastructure module provides the persistence and messaging layer for the Ludo Engine. It uses Redis for:

1. **Game state persistence**: stores active game state in Redis so games survive engine restarts and players can reconnect.
2. **Match metadata**: a hash per match holding the seats, colors, and status (the lobby source of truth; readiness lives in the game state blob).
3. **Pub/sub messaging**: publishes game events to Redis channels for cross-instance broadcasting.


---
---


## Files

| File | Role |
|------|------|
| [`redis.ts`](../../backend/app/ludo-engine/src/redis.ts) | `RedisGameStore` class: persistence layer using ioredis for game state, moves, and match metadata; also `publish()` (PUBLISH to `game:{gameId}`) and the `subscriber` connection |
| [`socket/event-publisher.ts`](../../backend/app/ludo-engine/src/socket/event-publisher.ts) | `EventPublisher`: serialises each `GameEvent` into a pub/sub payload and calls `store.publish()` |
| [`socket/redis-broadcaster.ts`](../../backend/app/ludo-engine/src/socket/redis-broadcaster.ts) | `RedisBroadcaster`: `PSUBSCRIBE game:*`, then forwards each message to the matching Socket.IO room |


---
---


## Key Types / Interfaces

### RedisGameStore (actual methods)

```typescript
class RedisGameStore {
  // Connections
  async connect(): Promise<void>                                          // Open the command and subscriber connections
  async disconnect(): Promise<void>                                       // Close both connections
  onReady(handler: () => void): void                                      // Run on every Redis `ready`, including the first connect (the wake trigger)
  async getAvatarMeta(userId: string): Promise<{ has: boolean; style?: string } | null>  // Read the cached avatar facts

  // Guest mode (registry + budgets, see docs/Guest-mode.md)
  async getGuestSession(token: string): Promise<GuestSession | null>      // Resolve guesttok:<sha256>; refuse non-pve records
  async settleGuestAbort(ipHash: string): Promise<void>                   // INCR guest:abort + free both live slots
  async releaseGuestRoom(ipHash: string): Promise<void>                   // Free both live slots only
  async revokeGuestToken(tokenHash: string): Promise<void>                // DEL guesttok:<sha256>

  // Main state (hash field "state")
  async createGame(gameId: string, activeColors?: PlayerColor[]): Promise<void>   // Fresh game, all 16 pieces in prison; one seat per colour, in the listed order (seat identity, not the rotation). `currentTurn` opens on the first colour in colour order among them, the same answer the start gate gives
  async loadGameState(gameId: string): Promise<GameState | null>                                       // Load the full GameState (single HGET)
  async saveGameState(gameId: string, state: GameState): Promise<void>                                 // Save the full GameState (+ 3 h expire)

  // Move history
  async saveGameState(gameId: string, state: GameState): Promise<void>                               // HSET the whole state blob + EXPIRE GAME_STATE_TTL_S (10800)

  // Match metadata (lobby / color selection)
  async getMatchData(gameId: string): Promise<Record<string, string> | null>                           // Read the match hash (seats, colors, status)
  async updateMatchData(gameId: string, fields: Record<string, string>): Promise<void>                 // Update specific match-hash fields
  async scanMatchKeys(): Promise<string[]>                                                             // SCAN all match:* hashes
  async scanGameKeys(): Promise<string[]>                                                              // SCAN all game:* hashes
  async setIdleSince(gameId: string, now: number): Promise<number>                                     // Stamp idle time (room < 2 seated) with HSETNX, so an existing window is never restarted; returns the effective stamp the caller arms its timer from
  async clearIdleSince(gameId: string): Promise<void>                                                  // Clear the idle stamp (room ≥ 2 seated)
  async clearMatchSeat(gameId: string, color: PlayerColor): Promise<void>                              // Free a non-host seat (delete its row and account record)
  async setSeatUser(gameId: string, color: PlayerColor, userId: string): Promise<void>                 // Record which account took a seat
  async clearSeatUser(gameId: string, color: PlayerColor): Promise<void>                               // Drop a seat account record
  seatUserFrom(matchData: Record<string, string> | null, color: PlayerColor): string | undefined       // Read a seat account from a match hash
  async abortMatch(gameId: string): Promise<void>                                                      // Mark a match ABORTED with a short TTL

  // Teardown / publish
  async deleteGame(gameId: string): Promise<void>                                                      // Delete the game state hash for a match
  async publish(gameId: string, message: string): Promise<void>                                        // Publish a message on game:{gameId} (pub/sub)

  // The room channel (M3): its own two keys, with the state's 86,400 s life
  async nextChatSeq(gameId: string): Promise<number>                                                   // INCR chat:game:<id>:seq (+ TTL); the line id, the React key and the block ledger's cut
  async appendChat(gameId: string, line: ChatLine): Promise<void>                                      // LPUSH chat:game:<id>:log + LTRIM 1,000 + TTL
  async chatTail(gameId: string): Promise<ChatLine[]>                                                  // LRANGE the log, drop a malformed line, reverse to oldest-first
  async currentChatSeq(gameId: string): Promise<number>                                                // GET the counter without spending a number (a block's cut is this + 1)
}
```

### The room channel's two keys

| Key | Type | Written by | Why it lives beside `game:<id>` rather than inside it |
|---|---|---|---|
| `chat:game:<id>:log` | list | `appendChat` (a player's line and every engine-written line) | The transcript is ~415 kB at its cap and the state snapshot is read on every frame; one key each means a chat eviction can only cost a transcript, never a game |
| `chat:game:<id>:seq` | string (counter) | `nextChatSeq` (`INCR`) | The total order, the React key, the dedupe between a replay and a live frame, and the cut a block is stamped with: all four need one monotonic number per room |

Both carry `GAME_CHAT_TTL_S` (86,400 s, from `common/src/chat.constants.ts`) refreshed on every write, so an idle room's transcript lapses with the
room that wrote it. Nothing is published on `game:<id>` for a player's line: the fan-out is the room's own
socket set, filtered per seat (see `Ludo-engine-socket-system.md`).


---
---


## Core Logic / Flow

### 1. Game State Persistence

```mermaid
sequenceDiagram
    participant Engine as LudoEngine
    participant Store as RedisGameStore

    Note over Engine,Store: Saving
    Engine->>Store: saveGameState(gameId, state)
    Store->>Store: Write the whole game state
    Store-->>Engine: done

    Note over Engine,Store: Loading
    Engine->>Store: loadGameState(gameId)
    Store->>Store: Read the game state
    Store-->>Engine: the game state
```

### 2. Pub/Sub Messaging

```mermaid
sequenceDiagram
    participant Engine as LudoEngine
    participant Pub as EventPublisher
    participant Redis as Redis channel game:{gameId}
    participant Cast as RedisBroadcaster
    participant Room as Socket.IO room {gameId}

    Engine->>Pub: emit a GameEvent (roll, move, exit, …)
    Pub->>Redis: PUBLISH game:{gameId} (JSON payload)
    Redis-->>Cast: message on the game:* pattern
    Cast->>Room: io.to(gameId).emit(event.type, payload)
```


---
---


## What Redis Spawns Per Game Session

Every live game creates a small set of Redis keys. There is **no per-cell or
per-board structure**: the board is never built or stored as a grid. Each game
session creates exactly two keys:

| Key | Type | What it holds |
|-----|------|---------------|
| `game:{gameId}` | Hash | **One** field `state` = the whole game state as one JSON blob (the one true copy) |
| `match:{gameId}` | Hash | Lobby directory: `id`, `status`, `gameType`, `playerCount`, `seatColors`, `inviteCode` (PvP only), `createdAt`, `startedAt`, `idleSince`, one seat row per slot (`player{1-4}_id`, `player{1-4}_color`, `player{1-4}_isBot`), and one `seatUser_<color>` field per seat holding the account that took it (keyed by colour, not by slot) |

Readiness is stored inside the game `state` blob (`state.readyPlayers`), not in the match hash.

That's the whole picture: **2 keys per game**: no matter how many pieces are
moving, how many bots are seated, or how many cells the board has. When the
game ends (or the room is aborted/expired), `deleteGame` / `abortMatch` removes
them or gives them a short expiry.

There is no separate move-history key: the recon log a player reads after a
reload is the bounded `state.log` array inside the state blob (see
[the game log](#the-game-log)), so one write per move persists both the board
and the narrative.

```mermaid
flowchart LR
    G["Game session<br/>gameId"] --> K1[("game:{gameId}<br/>Hash — field 'state'<br/>= GameState JSON")]
    G --> K3[("match:{gameId}<br/>Hash — seats, status")]
    G --> C["game:{gameId}<br/>pub/sub channel"]
```

### The pub/sub channel

On top of the two keys, each game also has a Redis pub/sub channel
`game:{gameId}`. The engine sends every event (roll, move, capture, game end)
to it; `RedisBroadcaster` picks it up and passes it to the Socket.IO room, so
all clients stay in sync even across several engine instances.


---
---


## How the Engine Handles Multiple Bots

### One bot per game + color (cached, not re-created)

The engine does **not** make a fresh bot object for every turn. Bots are
**created once per (game, color) pair and kept in a map**:

```typescript
// bot.ts — one map shared by the whole engine
const botMap = new Map<string, Map<PlayerColor, LudoBot>>();

export function getOrCreateBot(gameId, color, engine, store): LudoBot {
  if (!botMap.has(gameId)) botMap.set(gameId, new Map());
  const gameBots = botMap.get(gameId);
  if (!gameBots.has(color)) {
    gameBots.set(color, new LudoBot(gameId, color, engine, store));
  }
  return gameBots.get(color);
}
```

So a 4-player PvE game with 3 bots keeps **one `LudoBot` per bot color** (3
objects) for the whole match: reused every turn. A bot's only changing state
is its `gameId` + `color`; everything it needs to choose a move is **read again
from Redis each turn** via `loadGameState`. That keeps bots stateless and cheap.

### How turns are scheduled (one timer, run by the server)

Bots never act on their own. The `SocketServer` tells them when to play:

```text
game_started  → botScheduler.schedule(gameId, BOT_THINK_MS)                  // 500 ms thinking pause
piece_moved   → botScheduler.schedule(gameId, walk + BOT_THINK_MS + overlay) // the walk, then what the room paints
dice_rolled   → if no legal moves → botScheduler.schedule(gameId, roll.totalMs + BOT_THINK_MS) // 3100/2000 + 500
```

`walk` is `path.length * BOT_MOVE_STEP_MS` (220), and `overlay` is what the clients paint **after** the walk, which is
none of it on most moves. Both overlays are mounted by the client's own `finishMove()`, not on the move, so the two
delays are **added**: a max would fire the bot by the whole walk before the overlay had even opened. The overlay is one
exclusive branch on the move's own result, `enteredHome` first and `captured` second, so a move that lands home and also
captures adds one beat and not two:

| move | `overlay` |
| --- | --- |
| into home, room's effects rule on | `GOAL_CARD_TOTAL_MS` 1400: the ramp card and its fade |
| into home, rule off | `GOAL_FX_MS` 900: the confetti |
| capture that settled no clash, rule on | `CAPTURE_CARD_MS + CAPTURE_CARD_GRACE_MS`, 2210 + 150 |
| capture that settled no clash, rule off | 0 |
| anything else | 0 |

Two details about that column. A goal is never 0, because the celebration is not the rule's to switch off: the rule picks
*which* overlay, not whether the piece arrives; the client plays the starburst and the fanfare either way. And the rule is
read from `loadGameState`, the same call the bot reads its own turn from, so the engine and the SPA count one number off
one shared file. That read is async and this handler sits on the engine's broadcast path, so a store miss falls back to
the plain walk + pause rather than holding the bot forever: a mistimed bot turn is a hiccup, a bot that never plays is a
dead room.

A move that settled a clash is the exception in the other direction, and does not arm a timer here at all: `clash_result`
owns that card's deadline and `clash_card_released` is what fires the bot, so one owner keeps the guards from stacking
(the card's own receipt is already a deadline, and a second timer behind it would be a race with no visible winner).

`BotTurnScheduler.schedule` keeps **one timer per game** (`botTurnTimers`): it cancels the
old timer before starting a new one, so bot turns never overlap. When the timer
fires, it checks the current turn is a bot (`isBotSeat`, read from the persisted
state), gets the bot from `getOrCreateBot`, and calls `bot.takeTurn()`.

`takeTurn()` checks first:
1. Reads state from Redis; stops if the game is not active / it's not this
   bot's turn / it's the wrong phase.
2. Calls `engine.rollDice(...)`: the same path humans use.
3. Reads state again; if the turn changed (someone disconnected), it stops.
4. Picks the best move (`selectBestMove`) with a ~1.2s delay so the dice
   animation finishes.
5. Calls `engine.movePiece(...)`; bonus rolls / captures start the bot's next
   turn through the event loop.

```mermaid
sequenceDiagram
    participant Server as SocketServer
    participant Cache as botMap (per game+color)
    participant Bot as LudoBot
    participant R as Redis

    Note over Server,Cache: Turn moves to a bot
    Server->>Cache: getOrCreateBot(gameId, color)
    Cache-->>Server: cached LudoBot (created once per game+color)
    Server->>Bot: takeTurn()
    Bot->>R: loadGameState(gameId)
    R-->>Bot: state (authoritative)
    Bot->>R: rollDice → movePiece (same engine path as humans)
    R-->>Bot: result
    Note over Server,Bot: bonus/capture → engine event → triggerBotTurn again
```

### How bots are identified

A bot is not an account: its user id is the literal string `bot-<color>`
(`bot-green`), and it leaves no `User` row. That id lives in the `match:{gameId}`
hash and in the engine's game state. A bot seat gets no token of its own: the
engine auto-fills it from the hash when a human joins, so `bot-<color>` is never
a credential.
The hash also says what each seat *is*: the backend writes `player{n}_isBot`
(`'true'` on a bot seat, absent on a human one) beside `player{n}_id`, and the
engine's join path (`isBotMatchSeat`, `socket/join-manager.ts`) reads that field.
That flag is the only answer: the `bot-` prefix is the id namespace and nothing
more, so a seat whose flag is absent is a human seat however its id is spelled.
The same hash also carries the shown name, `player{n}_displayName`: for a bot seat
the backend writes `bot-<color> (<assistant>)` from the lobby's `botNames`, so the
label travels with the match and each client translates only the colour word.
The `bot-` prefix names a user id, and the two processes that build such an id
each keep a `BOT_PREFIX`: `socket/auth.ts` in the engine, which mints
`bot-<color>` for a seat's id, and `common/botname-enforce.ts` in the backend,
which does the same and whose `isReservedBotName()` keeps a human account out of
the namespace. Neither process reads the prefix to learn what a seat is: the
hash's `player<N>_isBot` is the answer: the same field the backend's abort
fan-out and `match.postgame` read: and a result reaches the database only for a
seat whose `User` row exists.

A **seat** is a different question from a user id, and the engine answers it from
the persisted state: `isBotSeat(state, color)` (`bot.ts`) reads the seat's
`isBot` flag: and only that flag. This is the helper the bot scheduler, the
rejoin path and the startup wake pass use, because the in-memory seat map is
empty after a restart and answering the question from it is what froze bot games.


---
---


## Piece-Level State: Why No Board Is Ever Built

The engine has **no board object, no 2D grid, no cell map** on purpose. The
board is an *ephemeral interface*: it is never created or saved: it
exists only in the code. Everything is tracked at the **piece level**: each
piece is a **node** that knows its spot on a 0–57 step line:

```typescript
export interface Piece {
  id: PieceId;     // e.g. "red-0" — the node's identity
  color: PlayerColor;
  step: number;    // -1=exited, 0=prison, 1-51=track, 52-56=home lane, 57=goal
  isInGoal?: boolean;  // true when step === 57 (frontend-compatible)
  isInBase?: boolean;  // true when step <= 0  (frontend-compatible)
}
```

The full "board" is only **16 pieces** (4 per color × 4 colors) held in one
array inside `GameState`. The board position is worked out **only when needed**
: `BoardMapper` turns a piece's `step` into a shared track spot only when a
rule asks for it (legal-move check, capture check, safe-zone check). The
engine never stores a 15×15 grid or a cell→piece map.

### Why this matters

1. **Nothing to create or keep in order.** There is no board structure in
   Redis to build, update, or tear down: only the one `GameState` JSON blob
   (2 keys per game total).
2. **A move changes a piece's step.** A move is `piece.step = to`, plus a
   capture (opponent pieces' `step = 0`). Two pieces on the same spot are found
   by asking "which other piece has the same track position as this node?":
   `findPiecesAtPosition`: no grid to look up.
3. **Move snapshots.** Because every rule reads the piece array from the
   latest `GameState`, a roll's legal-move snapshot is that array filtered
   at roll time. The server checks `move_piece` against that snapshot, so the
   piece-node model is also how the server stops cheats.
4. **Saving is direct.** The whole game: 16 piece-nodes, players, turn, pending
   moves: fits in one JSON blob, so `saveGameState` is one `HSET` and
   `loadGameState` one `HGET`.

### Estimated memory footprint

Because the board is only 16 piece-nodes in one JSON blob, a whole game is
**tiny in memory**. The numbers below are rough estimates of the `GameState`
JSON per game:

| What | Size (approx.) |
|------|----------------|
| Each piece-node (`{ id, color, step, isInGoal, isInBase }`) | ~80–100 bytes |
| **16 pieces** (always created, even in a 2-player game) | **~1.5 KB** |
| Each player entry (`PlayerMeta` with stats) | ~150–200 bytes |
| Turn / phase / pending-moves / misc fields | ~200–300 bytes |

That gives a typical `GameState` of about **2 KB**: regardless of mode. The
player count only changes the `players` array, not the piece array.

#### PvP (e.g. 2 humans)

| Key | Approx. size |
|-----|--------------|
| `game:{gameId}` (state) | ~2 KB (16 pieces + 2 players, plus up to 30 log lines) |
| `match:{gameId}` (lobby hash) | ~0.5 KB |
| **Total per PvP game** | **~2.5 KB** |

#### PvE (e.g. 1 human + 3 bots)

Bots make the game slightly heavier because **all 4 seats are filled**, so the
`players` array has 4 entries instead of 2:

| Key | Approx. size |
|-----|--------------|
| `game:{gameId}` (state) | ~2.3 KB (16 pieces + 4 players, plus up to 30 log lines) |
| `match:{gameId}` (lobby hash) | ~0.5 KB |
| **Total per PvE game** | **~2.8 KB** |

So a PvE game costs only a few hundred extra bytes over PvP in Redis: the
bots do **not** multiply the state. The extra footprint from bots shows up
outside Redis:

- **PostgreSQL:** nothing. A bot is not an account, so a finished game writes no
  rows for it.
- **Engine memory:** one cached `LudoBot` object per bot color (a few hundred
  bytes each), kept for the whole match in `botMap`.
- **Timers:** one `setTimeout` per game for bot turns: never one per bot, so
  bot count does not add timers.

The short version: **bots add a tiny fixed cost (a few hundred bytes of Redis
and one small cached object each): they do not scale the state.** Even
with 3 bots the whole game is still a ~2–3 KB JSON document.

### What if the board also had to be built?

The frontend board is a **15×15 grid (225 cells)**. If the engine had to build
and track that grid too (one state object per cell), the cost rises sharply:

| What | Size (approx.) |
|------|----------------|
| Each cell entry (`{ type, owner, safe, pieces[] }`) | ~100–150 bytes |
| **225 cells (15×15)** | **~22–34 KB** |
| The 16 piece-nodes (still needed: pieces keep their own position) | ~1.5 KB |
| Per-cell occupancy lists (which piece sits on each cell) | ~0.5–1 KB |
| **Grid-based `GameState` total** | **~24–36 KB** |

Compare that with the piece-node model's **~2–2.3 KB**: the grid approach is
**roughly 10–15× bigger** before a single move is made.

The extra cost isn't only size: it's *work*:

1. **Two places to keep in sync.** Pieces would have a `step`, and the grid
   would also record where each piece sits. Every move must update both: twice
   the places for a bug.
2. **Every move touches two cells.** A piece leaving cell A and landing on cell
   B means two cell updates (clear A, fill B), instead of the piece-node's one
   `piece.step = to`.
3. **Blockades and captures get harder.** A blockade is "2+ pieces on one
   cell". With a grid you still have to scan cells or build a reverse lookup,
   the piece-node model answers the same question with one
   `findPiecesAtPosition` query.
4. **Bigger saves.** The same `HSET game:{gameId} state <JSON>` now writes a
   24–36 KB blob on every roll/move instead of a ~2 KB one: about 10× more
   network and Redis write cost per action.

Even a "lean" grid (a flat cell-type array + a separate occupancy map) only
saves part of that and still duplicates the piece positions. The piece-node
model already *is* the occupancy map: **16 nodes with a `step` field answer
"where is everything?" without ever building a board.**


---
---


## Data Structures

### Key Patterns

| Pattern | Type | TTL | Description |
|---------|------|-----|-------------|
| `game:{gameId}` | Hash | 10800s (3h) | One field `state` = serialized GameState JSON |
| `match:{gameId}` | Hash | 3600s (aborted) | Lobby directory: `id`, `status`, `gameType`, `playerCount`, `seatColors`, `inviteCode` (PvP only), `createdAt`, `startedAt`, `idleSince`, one seat row per slot (`player{1-4}_id`, `player{1-4}_color`, `player{1-4}_isBot`), and one `seatUser_<color>` field per seat holding the account that took it (keyed by colour, not by slot). **Co-owned**: mutated by both the engine (via `RedisGameStore` helpers) and Nest (via `match/*.service.ts`). The backend reads `game:{gameId}` state through `isSeatFinalized()` only to check seat liveness; it never writes to `game:*`. |
| `guesttok:{sha256(token)}` | Hash | 3600s (1h) | Guest handshake registry, written by the backend: `gameId`, `color`, `mode`, `ip`. The engine reads it at handshake and deletes it on abort settlement; the record is the authority for the room and the seat. |
| `guest:abort:{sha256(ip)}`, `guest:live:{sha256(ip)}`, `guest:rooms:live` | Counter | 21600s, 3600s self-heal | Guest-mode budgets, **co-owned** with the backend. The engine increments the abort counter and frees both live slots when a guest aborts or finishes. See [Guest-mode.md](../Guest-mode.md). |

### Value Format

Game state is stored as JSON under the `state` field of the game hash:

```json
// game:{gameId} → field "state"
{
  "id": "uuid",
  "pieces": [{ "id": "red-0", "color": "red", "step": 0 }],
  "players": [{ "color": "red", "status": "active", "isBot": false, "lastRoll": 4 }],
  "currentTurn": "red",
  "turnPhase": "WAITING_FOR_ROLL",
  "pendingLegalMoves": [],
  "status": "waiting",
  "readyPlayers": [],
  "log": [{ "kind": "roll", "color": "red", "value": 4, "bonus": false, "at": 1767225600000 }]
}
```

`log` is the newest 30 lines, oldest first (see [the game log](#the-game-log)); `lastRoll` is
the face that seat's die last landed on, absent until its first roll.


---
---


## Logic Paths Summary

### Save Game State Path
```
saveGameState(gameId, state)
  ├── HSET game:{gameId} state <JSON>
  ├── EXPIRE game:{gameId} GAME_STATE_TTL_S
  └── Done
```

### Load Game State Path
```
loadGameState(gameId)
  ├── HGET game:{gameId} state
  │   ├── Found → deserialize JSON to GameState
  │   │   └── withWallBreakerDefaults(state)
  │   │       ├── player.wallBreakerTokens === undefined → 0
  │   │       ├── stats.clashDefendsWon / clashAttacksWon / clashAttacksLost /
  │   │       │   clashDefendsLost === undefined → 0
  │   │       └── stats.clashWallBattlesWon / threeSixes / piecesLost /
  │   │           clashWallsAttacked / clashWallsDefended === undefined → 0
  │   └── Not found → return null
  └── Done
```

`withWallBreakerDefaults` is the ONE door the state comes back through: a live room survives a redeploy in
Redis, so a `GameState` without the Wall Breaker fields can be loaded mid-game, and it is normalised
there. Every NUMERIC field feeds
arithmetic (`wallBreakerTokens - 1` on an armed wall break, `+ 1` per clash won against a single defender up
to `WALL_BREAKER_TOKEN_CAP`, `stats.clashAttacksWon += 1` and `stats.clashDefendsWon += 1` per resolved
clash round, `stats.clashWallBattlesWon += 1` when a wall chain is won, and the
match-row counters the engine tallies per seat), and `undefined - 1` is
`NaN`: one NaN seat would stay broken for the rest of the
match, because every later turn reads the poisoned counter back out of Redis. Normalizing at the
load site (rather than at each read) keeps the fix in one place; the per-site `?? 0` reads stay as
A second guard for a state that is handed around in memory. `wallBreakerArmed` needs no normalizer: it is
read as `=== true`, so an absent field is off. `0` is also the honest reading: a state without
the fields deals no token and has broken no wall.

### The game log

The recon panel a player reads is engine state, not client text. `state.log` is an
array of at most `LOG_CAP` (30) semantic entries: `kind`, the seat colour, the face or the
victim colour, never a rendered sentence: appended by `pushLog()` (`game-log.ts`) at the
same sites that emit the frames, so the entry rides the `saveGameState` the move was going
to write anyway:

```
rollDice            → roll | thirdSixForfeit        (engine.ts)
applyMoveOutcome    → capturedPiece, failcapturePiece, wallBrokenBonusRoll,
                      wallAttackFailed, bonusRollAgain   (turn.ts, both the plain move
                      and the resolved clash pass through it)
skipArmedWallBreak  → wallBreakerSkipped                    (engine.ts)
handleEndGame       → playerAborted                  (socket/post-game.ts)
```

Two rules keep it honest. It ships **in `game_joined` only**: `state_update` strips it in
`EventPublisher`, and every event frame (`dice_rolled`, `piece_moved`, `turn_skipped`,
`player_aborted`) carries the entries it wrote in its own `log` field, so a live client
never re-derives a line and a rejoining client rebuilds the panel from one snapshot. And the
same seat field `players[].lastRoll` is stamped by the true roller in `rollDice`, so a
rejoined client shows the right face on the right seat instead of guessing the roller from
`currentTurn` (which the engine has already advanced on a forfeit or a no-move roll).

Because the entries store colours rather than names, a language switch re-renders the whole
panel in the new language: including lines from before the switch.

### Publish Event Path
```
publish(gameId, message)
  └── PUBLISH game:{gameId} <message>
```


---
---


## Dependencies

| Dependency | Purpose |
|-----------|---------|
| `ioredis` | Redis client for Node.js: supports pub/sub, pipelining, hashes, and lists |


---
---


## What Pub/Sub Is (plain English)

Redis **pub/sub** is a fire-and-forget message bus. One Redis client *publishes*
a message to a **channel** (a named topic, like `game:abc123`); any number of
other clients that are *subscribed* to that channel receive a copy of the
message. It is a broadcast: there is **no storage, no acknowledgement, no
queue**. If a subscriber is not connected (or not subscribed yet) when a
message is published, it never sees it. That is exactly why the engine keeps
the durable `GameState` in Redis *and* uses pub/sub purely as a live signal to
connected clients.

This project uses **two independent pub/sub domains**: one in the ludo-engine
(driving game broadcasts) and one in the backend (driving notifications). Each
does the same *publish → subscribe → forward* dance, but on different channels
for different audiences:

| Domain | Publishing side | Subscribing side | Channel shape | What it forwards to |
|---|---|---|---|---|
| **Game events** | `EventPublisher` → `RedisGameStore.publish()` | `RedisBroadcaster` (pattern `game:*`) | `game:{gameId}` | Socket.IO room `{gameId}` |
| **Notifications** | `NotificationService.notify()/broadcast()` (backend) | `NotificationService` subscriber | `notify:{userId}` and `notify:all` | The account's `user:` socket room |

### The game-event pub/sub flow

The engine keeps **two Redis connections** per store: one `client` for
reads/writes and one `subscriber` (a `duplicate()`) purely for listening. When
a turn changes the game, `LudoEngine` fires a `GameEvent`; `EventPublisher`
serialises it and `RedisGameStore.publish()` calls
`PUBLISH game:{gameId} <json>`.

On the listening side, `RedisBroadcaster` opens a **pattern subscription**
(`PSUBSCRIBE game:*`) so it catches every game's channel without knowing the
ids ahead of time. Every published message arrives on the `pmessage` handler,
which:

1. checks the pattern is `game:*`,
2. strips the `game:` prefix to recover the `gameId`,
3. parses the JSON payload, and
4. `io.to(gameId).emit(data.type, data)`: i.e. it re-emits the payload onto
   the **Socket.IO room for that game**, which is what reaches the
   browsers.

```mermaid
sequenceDiagram
    participant Engine as LudoEngine (make a move)
    participant EP as EventPublisher
    participant Pub as Redis client (publish)
    participant Sub as Redis subscriber (PSUBSCRIBE game:*)
    participant Broad as RedisBroadcaster
    participant IO as Socket.IO room {gameId}
    participant Browser

    Engine->>EP: emit GameEvent (e.g. dice_rolled)
    EP->>Pub: PUBLISH game:{gameId} <json payload>
    Pub-->>Sub: message on game:{gameId}
    Sub->>Broad: pmessage(game:{gameId}, payload)
    Broad->>IO: io.to(gameId).emit(type, payload)
    IO-->>Browser: client receives dice_rolled
```

**Why Redis for this?** The pub/sub hop decouples "what happened" from "who
should hear it". The engine publishes an event; it does not know or care
how many tabs/instances are connected. Because this stack currently runs a
**single engine instance**, the same effect could be reached by emitting
straight to Socket.IO: but routing through Redis means the design is ready for
multiple engine instances/processes (each one subscribes to `game:*` and they
all stay in sync), with no change to the publishing logic.

> **Not to be confused with the durable store:** pub/sub channels
> (`game:{gameId}`, `notify:*`) are *transient*: they carry live messages only.
> The persistent keys live in the **Data Structures** table above. A game's
> state survives a restart because it is saved with `HSET`; a pub/sub message,
> like a toast or a live board update, is gone the moment it stops being
> connected.

### The notification pub/sub flow (backend, for context)

The `NotificationService` mirrors the same pattern. `notify()` publishes to
`notify:{userId}` (per-recipient) and `broadcast()` to `notify:all` (global).
A single pattern subscriber (`notify:*`) receives the message and hands it to the
realtime gateway, which emits it to that account's `user:` room (or to every
socket, for `notify:all`). Nothing is stored on the pub/sub path by itself: the
`notify()` variant also writes the two `notif:` keys first (a Redis hash plus its
unread zset, 14 day TTL), so the message is in the bell on the next connect even
if no socket was open.

For full detail see `Backend-notification-module.md`.
