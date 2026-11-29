# Ludo Engine Player Handler Module

This document describes turns, readiness, reconnect windows, departure and room close.

## Table of Contents

1. [Overview](#overview)
2. [Files](#files)
3. [Turn and Ready Rules](#turn-and-ready-rules)
4. [Reconnect Windows](#reconnect-windows)
5. [Departure and Room Close](#departure-and-room-close)
6. [Core Logic / Flow](#core-logic--flow)
7. [Configuration](#configuration)
8. [Dependencies](#dependencies)

## Overview

The player-handler module owns the **seat lifecycle** that is not tied to a socket
object: whose turn it is, what "ready" means, how long a dropped seat is held, how a
seat leaves, and when the room itself must close. Keeping these rules here means the
socket handlers call one implementation instead of re-deriving the same conditions.

The module is split by responsibility:

- `turn.ts`: colour order, ready gate, turn advance, system chat lines.
- `reconnect.ts`: arm, expire and restore a disconnected seat.
- `departure.ts`: park a seat, capture its exit record, decide quorum and close a
  room.
- `index.ts`: the public door; the socket layer imports from this file.

## Files

| File | Role |
|------|------|
| [`index.ts`](../../backend/app/ludo-engine/src/player-handler/index.ts) | Re-exports `advanceTurnInState`, `firstActiveColor`, `handlePlayerReady`, the three reconnect helpers and the four departure helpers. |
| [`turn.ts`](../../backend/app/ludo-engine/src/player-handler/turn.ts) | `COLORS`, `hasChat()`, `writeSystemChat()`, `firstActiveColor()`, `advanceTurnInState()` and `handlePlayerReady()`. |
| [`reconnect.ts`](../../backend/app/ludo-engine/src/player-handler/reconnect.ts) | `startReconnectGrace()`, `expireReconnectGrace()` and `restoreSeatOnReconnect()`; owns the per-room grace window. |
| [`departure.ts`](../../backend/app/ludo-engine/src/player-handler/departure.ts) | `captureExitRecord()`, `departSeat()`, `closeRoom()` and `hasQuorum()`; the single terminal decision. |

## Turn and Ready Rules

### Colour order

Turn order is always `blue → red → green → yellow`, regardless of the order seats
were filled. `firstActiveColor()` is the opener; `advanceTurnInState()` walks the same
canonical order. An unknown `currentTurn` finishes the game rather than looping.

A disconnected seat with an open grace window **holds** the turn: the game pauses on
that colour and resumes in place on reconnect. An exited, inactive or expired seat is
skipped.

### Ready gate

`handlePlayerReady()` starts a room only when:

- at least two seats are `active`, and
- every active seat is in `readyPlayers`.

A lone host marking ready cannot flip a PvP room to `active`. On start the engine
sets `currentTurn` from `firstActiveColor()`, writes the one `started` system line for
a PvP room, emits `game_started`, then emits `state_update` so no client has to guess
the opener.

## Reconnect Windows

`reconnectWindowMs()` chooses the window from the room type and status:

| Room | Window | Behaviour at expiry |
|------|--------|---------------------|
| PvP active | 45 s (`DISCONNECT_GRACE_MS`) | The seat departs; the room continues if quorum remains. |
| PvP waiting | 5 min (`WAITING_SEAT_GRACE_MS`) | A participant's seat is released; the host's room closes. |
| PvE | 1 h (`SINGLE_SOCKET_DISCONNECT_GRACE_MS`) | The single-socket room closes. |
| Hotseat | 5 s (`HOTSEAT_DISCONNECT_GRACE_MS`) | The single-socket room closes. |

A live PvP room pauses only when the dropped seat holds the turn. PvE, hotseat and a
waiting room never pause.

`startReconnectGrace()` is idempotent (an existing entry returns), refuses a seat that
is not `active` or is already finished, persists the deadline, emits
`player_disconnected`, and arms a timer one second late so an early fire re-reads
instead of pruning.

`restoreSeatOnReconnect()` clears the grace entry even when the seat cannot be
revived, so a stale entry cannot resurrect a finished seat later. It restores only a
`disconnected`, unfinished seat and clears the pause when that seat owned it.

## Departure and Room Close

`departSeat()` is the one departure path for timeout, explicit leave and `end_game`:

1. A terminal seat is a no-op.
2. A waiting-room participant can be released without a game turn; a waiting host's
   departure closes the room.
3. In a live game the seat's pieces are parked (`step = -1`), the seat becomes
   `exited`/`finished`, and its `departedReason` is recorded.
4. If the seat held the turn, the turn advances.
5. Any clash or deferred capture it was part of is cancelled.
6. The exit record is captured before the tallies are lost; it stays on the seat until
   the backend confirms the row.
7. A single-socket room, or a PvP room left below quorum, closes through
   `closeRoom()`.
8. Otherwise the room continues and this seat's record is posted on its own.

`closeRoom()` writes the abort marker first, captures every human seat that has no
submitted record, posts them, emits `game_expired`, deletes the game state and calls
the in-memory cleanup callback.

`hasQuorum()` is the single definition of a live room: at least two human seats that
are neither `exited` nor `inactive`. A seat inside its reconnect window still counts.

## Core Logic / Flow

### Player disconnects

`socket-handlers` → `startReconnectGrace()` → persist deadline, pause if needed,
emit `player_disconnected`/`state_update`, arm timer.

### Player reconnects

`join-manager` → `restoreSeatOnReconnect()` → clear grace, mark active, clear pause,
persist → normal join flow resumes.

### Grace expires

`expireReconnectGrace()` → waiting room: release or close; single-socket room: close;
live room: `departSeat(..., 'timeout')`.

### Room teardown

`departSeat()` / `expireReconnectGrace()` / idle lobby → `closeRoom()` → abort marker,
exit records, `game_expired`, delete state, cleanup.

## Configuration

| Value | Owner |
|-------|-------|
| `DISCONNECT_GRACE_MS` 45 s | `timing.ts` |
| `WAITING_SEAT_GRACE_MS` 5 min | `timing.ts` |
| `SINGLE_SOCKET_DISCONNECT_GRACE_MS` 1 h | `timing.ts` |
| `HOTSEAT_DISCONNECT_GRACE_MS` 5 s | `timing.ts` |

## Dependencies

- `RedisGameStore`: state, match hash and seat deletion.
- `MoveValidator`: `piecesInGoal` at record capture.
- `game-chat.ts`: `seatDisplayName()` and system-line builders.
- `result-submitter`: the injected `submitExits` callback.
- `idle-lobby.ts` / `post-game.ts` / `room-lifecycle.ts`: the callers of
  `closeRoom()` and the wake pass.

