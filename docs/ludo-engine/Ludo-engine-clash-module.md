# Ludo Engine Clash (QTE) Module

This document describes the server-authoritative clash, a quick-time event (QTE), including its timeline, press handling, chains and recovery.

## Table of Contents

1. [Overview](#overview)
2. [Files](#files)
3. [Key Types](#key-types)
4. [Server-Authoritative Timeline](#server-authoritative-timeline)
5. [Core Logic / Flow](#core-logic--flow)
6. [Chain and Wall Rules](#chain-and-wall-rules)
7. [Bot Pacing](#bot-pacing)
8. [Recovery](#recovery)
9. [Configuration](#configuration)
10. [Dependencies](#dependencies)

## Overview

Clash mode turns a capture into a **server-authoritative quick-time event**. With the
room rule on, a landing that would capture does not apply immediately. The engine
starts a clash instead: both seats are shown a key, and the side with more accepted
presses when the window closes wins. The loser's piece goes home: including the
attacker, if the defender wins.

The client renders the race and sends presses. It never decides a winner, a press
count or a deadline. Every deadline is stamped by the engine on the persisted
`ClashState`; the client derives its animation from those absolute stamps.

Two files split the responsibility:

- `clash.ts`: `ClashManager`: start a round, draw the pads/keys, validate and count a
  press, persist the clash.
- `clash-engine.ts`: `ClashEngine`: phase timers, bot pressers, resolution, chain
  handling, result-card hold and recovery.
- `clash-pace.ts`: pure bot timing.

## Files

| File | Role |
|------|------|
| [`clash.ts`](../../backend/app/ludo-engine/src/clash.ts) | Key pools, `drawClashPads()`, switch scheduling, `keyFor()`, `ClashManager.startClash()` and `recordPress()`. |
| [`clash-engine.ts`](../../backend/app/ludo-engine/src/clash-engine.ts) | `ClashEngine`: arm announce/countdown/press/resolve timers, run bot pressers, resolve captures/repulses, drive chains, hold result cards and re-arm after boot. |
| [`clash-pace.ts`](../../backend/app/ludo-engine/src/clash-pace.ts) | Pure `botPace()` / `botPressTimes()`: reaction pause, ramp, jitter, one casual stumble and one re-read per key switch. |
| [`rng.ts`](../../backend/app/ludo-engine/src/rng.ts) | Seeded generator used for key draws, switches and bot presses, so one seed replays a whole round. |

## Key Types

`ClashState` (in `types.ts`) is the persisted round:

```ts
type ClashState = {
  attacker: PlayerColor;
  defender: PlayerColor;
  attackerKey: string;       // opening letter
  defenderKey: string;
  attackerKeys?: string[];   // only when key-shift is on
  defenderKeys?: string[];
  switchAt?: number[];       // absolute switch instants
  attackerPads: string[][];  // touch pads, one per key
  defenderPads: string[][];
  target: number;            // 42, or scaled for key shift
  duration: number;          // seconds
  startedAt: number;
  announceDeadline: number;
  countdownDeadline: number;
  pressDeadline: number;
  phase: 'announce' | 'countdown' | 'pressing';
  attackerPresses: number;
  defenderPresses: number;
  lastPressAt: Partial<Record<PlayerColor, number>>;
  round: number;
  totalRounds: number;
};
```

`PendingCapture` holds the deferred move and the chain ledger:
`capturedPieceIds`, `remainingDefenderIds`, `beatenDefenderIds`, `round`,
`totalRounds`, `wallBattles` and the seam (`lastKeys`, `padHistory`).

## Server-Authoritative Timeline

The shared timings in `common/src/timing.constants.ts` are the contract:

| Phase | Length | What the client may do |
|-------|--------|------------------------|
| announce | 1,500 ms | See "CLASH!"; keys hidden. |
| countdown | 3,000 ms | See 3-2-1; keys hidden. |
| pressing | 5,000 ms (+1,500 per key shift) | Press the live key. |
| result card | 2.7 s pair, 3.6 s wall, 4.0 s breach, 1.4 s text-only | Watch; no input. |

The server stamps `announceDeadline`, `countdownDeadline` and `pressDeadline` once in
`ClashManager.startClash()`. All clients use the same `serverNow`, so two tabs cannot
derive different windows.

## Core Logic / Flow

### 1. Start

1. The move validator reports a capture and the room has `clashMode` on.
2. `ClashEngine.startClash()` gets the game lock, reads the state, and creates one
   seeded RNG for the round.
3. `ClashManager.startClash()` draws one pad per side. A pad is four distinct letters
   from that side's pool; adjacent pads share no letter; at most two pads may use the
   same letter in the same position.
4. It stamps the absolute deadlines, writes `state.clash`, persists the state and
   publishes `clash_start` with the keys, pads, deadlines, target and `serverNow`.
5. `ClashEngine.armClashPhaseTimers()` arms the phase transitions from those same
   deadlines. A restart therefore resumes mid-phase instead of restarting the window.

### 2. Press

`ClashEngine.recordClashPress()` takes the game lock and calls
`ClashManager.recordPress()`:

- only `phase === 'pressing'` and `now <= pressDeadline` count;
- a human press must equal `keyFor(clash, color)`, the letter live **right now**
  (not necessarily the opening letter);
- two accepted presses from one side must be at least `CLASH_PRESS_CAP_MS` apart;
- the tablet weight is clamped to `CLASH_TAP_COUNT` (1.5), so one tap is worth at
  most one and a half presses;
- the press is persisted, then published as `clash_press`.

When the meter reaches the round's target, resolution is scheduled **outside** the
lock (a re-entrant lock would deadlock).

### 3. Resolve

`resolveClashOutcome()` runs once under the game lock:

- timeout: most presses wins; a tie goes to the attacker;
- attacker wins: the capture applies through the ledger;
- defender wins: the attacker is repulsed and sent home;
- both paths update per-seat clash tallies, apply `applyMoveOutcome()` once, clear
  `state.clash` and `state.pendingCapture`, persist, and emit `piece_moved`,
  `state_update` and `clash_result`.

A result card freezes input until `resultCardUntil`. A client that drew the card may
report `clash:card_done`; the engine accepts only a participant of that card and
only shortens the deadline. Cards nobody can report (bot-vs-bot or hotseat) are timed
to their own length plus `CARD_HOLD_MARGIN_MS`.

## Chain and Wall Rules

A landing square can hold a wall of two or more defenders. A clash against a wall is
resolved as a **chain**: one round per defender, in ascending piece-id order.

- Winning an intermediate round sends that defender home, increments the ledger and
  starts the next round after the wall card.
- Losing any round ends the chain with the attacker repulsed.
- Winning the final round sends every remaining defender home and pays the wall's
  re-roll.
- A chain win against exactly one defender returns one Wall Breaker token, up to
  `WALL_BREAKER_TOKEN_CAP` (3). A wall pays no token.

`orderDefenderIds()` makes the chain deterministic across state reloads. A round
always names its own defender, even when the square holds pieces of several colours.

## Bot Pacing

A bot does not mash on a fixed interval. `clash-pace.ts` produces an absolute press
schedule:

- profile target: 38 presses (`fast`) or 33 (`casual`);
- fixed reaction pause: 400 ms fast, 700 ms casual;
- the first three gaps are stretched (1.25, 1.15, 1.07) so the opening is human-shaped;
- interval base 128 ms fast / 135 ms casual, with up to 30 ms jitter;
- one casual-only stumble of 150-250 ms;
- one 150 ms re-read after each mid-round key switch;
- the last press lands 100 ms before the deadline, so the write and broadcast finish
  before the resolver reads the meters.

The fast profile's 38-press target cannot reach the 42-press win target, so it can
only win at the deadline, never end the round early. Against a human, the bot's
fast/casual draw is its win chance; against another bot, one side is assigned fast and
the other casual.

## Recovery

`ClashEngine.startRecoverySweep()` is the crash/restart backstop:

1. **Boot re-arm:** scan every `game:<id>` key. An active game with a clash re-arms its
   phase timers; an active game with a pending capture but no clash resumes the chain.
2. **5 s sweep:** advance announce → countdown → pressing when a deadline has passed,
   resolve a pressing clash whose deadline passed, and force-resolve an orphaned clash
   after the outer grace bound.
3. **Mid-chain pause:** a paused chain is left for the dropped seat's reconnect; the
   sweep does not start its next round.
4. **Result-card hold:** `forget(gameId)` clears the timer maps and card handshake when
   the room is torn down.

All timer callbacks carry the round they were armed for. A leftover timer from round N
cannot resolve round N+1.

## Configuration

| Value | Owner | Meaning |
|-------|-------|---------|
| `CLASH_TARGET` 42 | [`clash.ts`](../../backend/app/ludo-engine/src/clash.ts) | Base presses to win; scales with the press window. |
| `CLASH_TAP_COUNT` 1.5 | `common/src/clash.constants.ts` | Maximum weight of one tablet tap. |
| `WALL_BREAKER_TOKEN_CAP` 3 | `common/src/clash.constants.ts` | Wall Breaker hand ceiling. |
| `CLASH_PRESS_CAP_MS` 110 | `timing.ts` | Minimum gap between accepted human presses. |
| `CLASH_KEYSHIFT_EXTRA_MS` 1500 | `timing.ts` | Press-window extension per key shift. |
| `CLASH_SWEEP_INTERVAL_MS` 5000 | `timing.ts` | Orphaned-clash sweep cadence. |
| `CLASH_SWEEP_GRACE_MS` 18000 | `timing.ts` | Outer cleanup bound from clash start. |
| `CLASH_BOT_*` | `timing.ts` | Reaction, base, jitter and re-read costs. |

The full timing table is in [Constant-list.md](../Constant-list.md) and the rendered
client contract is in
[Frontend-game-module.md](../frontend/Frontend-game-module.md).

## Dependencies

- `RedisGameStore`: persisted `state.clash`, `state.pendingCapture` and press meters.
- `MoveValidator` / `applyMoveOutcome()`: applies a resolved capture exactly like a
  normal move.
- `EventPublisher`: `clash_start`, `clash_phase`, `clash_press`, `clash_result`,
  `clash_card_released`.
- `LudoEngine`: supplies the per-game lock and emit hook, so clash timers serialize
  with every other engine write.
- `common/src/timing.constants.ts`, `common/src/clash.constants.ts`: shared values.


