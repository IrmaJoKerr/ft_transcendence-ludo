# Constant List

Every tunable that decides how the app behaves: its value, the file that owns it and what it changes.

Each number appears once, under the file that exports it. A value that **two builds count** is declared once in `common/src` and reaches each tree as a generated copy (see
[the shared folder](#the-shared-folder)); everything else that has to exist on both sides of the wire
is a mirror, named in the row and collected again in §18.


---


## Table of Contents

- [Legend](#legend)

**Shared**

0. **[The shared folder](#the-shared-folder)**: the one declaration each build copies: chat, the 33 timings, the Wall Breaker hand, and the rule for what belongs there

**Engine**

1. **[Engine timing](#1-engine-timing)**: every delay the engine owns: clash windows, turn pacing, transport, lifecycle
2. **[Clash rules](#2-clash-rules)**: target presses, key grids, tap weight, bot pacing profiles and draw odds
3. **[Board rules](#3-board-rules)**: track and home-lane steps, safe squares, base exit, the three-six rule, Wall Breaker hand
4. **[Bot valuation](#4-bot-valuation)**: the one score scale the bot ranks moves on

**Backend**

5. **[Auth lifetimes and passwords](#5-auth-lifetimes-and-passwords)**: token TTLs, cookies, 2FA challenge, login lockout ladder
6. **[CSRF, bot and token shapes](#6-csrf-bot-and-token-shapes)**: cookie/header names, prefixes, audiences
7. **[Route rate limits](#7-route-rate-limits)**: per-route `@Throttle` table and the global backstop
8. **[Guest budgets](#8-guest-budgets)**: per-address mints, live rooms, abort weight, token lifetime
9. **[Transport, presence and storage](#9-transport-presence-and-storage)**: socket caps, presence refresh, Redis TTLs, read caps
10. **[Scoring and achievements](#10-scoring-and-achievements)**: rating deltas and all 16 achievement thresholds
11. **[Friends](#11-friends)**: pending-request expiry and decline cooldown

**Frontend**

12. **[Theme and palette](#12-theme-and-palette)**: seat colours, presence colours, CSS design tokens
13. **[Client timing](#13-client-timing)**: every presentation delay: clash cards, dice brake, path, capture burst, the goal's celebration, guards
14. **[Client cadences](#14-client-cadences)**: token refresh, room-push debounce and repair, cross-tab locks, toasts
15. **[Layout, size and z-index](#15-layout-size-and-z-index)**: board geometry, clash card, chat card, touch pad, nav fit, toast stack
16. **[Audio](#16-audio)**: master volume and the blip defaults
17. **[Browser storage](#17-browser-storage)**: localStorage keys and settings defaults

**Contracts**

18. **[Mirrored values](#18-mirrored-values)**: every value that must agree across files, with its owner and its mirror
19. **[Where a new constant goes](#19-where-a-new-constant-goes)**: the placement rules

- [Notes](#notes)


## Legend

| Icon | Layer |
|---|---|
| ⚙️ | Ludo engine: `backend/app/ludo-engine/src` |
| 🗄️ | Backend API: `backend/src` |
| 🖥️ | Frontend single-page application (SPA): `frontend/src` |
| 🎨 | Stylesheet: `frontend/src/styles/` (a theme table per era, plus `app.css`) |
| 📦 | Shared: declared once in `common/src`, copied into each tree at `src/__shared__` by `npm run sync:shared` |
| 🔗 | Mirrored: the same value exists on the other side of the wire (see [§18](#18-mirrored-values)) |

**How to read a row**

- **Owner, not usage.** A constant is listed once, under the file that exports it. Call sites are
  named only where they change what the number means.
- **Units.** `_MS` is milliseconds, `_S` is seconds, `TTL` is whatever form the code stores (a JWT
  lifetime string such as `'24h'`, or Redis seconds); a number with no suffix is a count, a ratio or
  a pixel value as the description says.
- **`(inline)`** marks a literal with no name that is still load-bearing, quoted because a reader
  changing the feature needs it. Everything without that mark is a named declaration.
- **Values are the current values in the source tree.**


<a id="the-shared-folder"></a>

## The shared folder

`common/src` is the one place a value lives when **more than one build counts it**. Each build is its
own TypeScript root and its own compose context, so none can import a sibling folder: the copy is
generated into `src/__shared__` by `scripts/sync-shared.mjs` (on `prebuild`/`predev`, and by
`COPY --from=shared` in the backend, studio and engine images). The copies are gitignored build output
and are never edited; `node scripts/sync-shared.mjs --check` fails on drift.

| File | Holds |
|---|---|
| [`common/src/chat.constants.ts`](../common/src/chat.constants.ts) | `CHAT_MAX_CHARS` 300, `CHAT_COOLDOWN_MS` 2000, `CHAT_HISTORY` 500, `GAME_CHAT_MAX_LINES` 1000, `GAME_CHAT_FALLBACK_LINES` 400, `GAME_CHAT_TTL_S` 10800 (imported from `timing.constants`), and `chatLength()` |
| [`common/src/timing.constants.ts`](../common/src/timing.constants.ts) | the shared timing constants both builds count, plus the room's idle window: `CLASH_ANNOUNCE_MS` 1500, `CLASH_COUNTDOWN_MS` 3000, `CLASH_PRESS_MS` 5000, `SCENE_ATTACK_MS` 700, `SCENE_WALL_BEAT_MS` 900 (a wall's own beat, after the impact), `SCENE_WALL_ATTACK_MS` 1600 (a wall's attack act), `SCENE_JAIL_MS` 1000, `SCENE_CLOUD_MS` 1400 (the breach's own act), `RESULT_FX_MS` 1700 (the sum of the two acts every card has), `RESULT_HEADLINE_READ_MS` 1000, `CLASH_RESULT_MS` 2700 (the scene + the read window), `CLASH_WALL_RESULT_MS` 3600 (that card + the beat), `CLASH_BREACH_RESULT_MS` 4000 (a wall's attack + cloud + jail, no read window), `CLASH_TEXT_ONLY_MS` 1400 (the card with the acts switched off), `CARD_HOLD_MARGIN_MS` 200 (the receipt's one-way trip, and the slack on a card nobody sits on), `CAPTURE_CARD_HOLD_MS` 210, `CAPTURE_CARD_FADE_MS` 300, `CAPTURE_CARD_MS` 2210 (the gesture + the hold + the fade), `CAPTURE_CARD_GRACE_MS` 150, `GOAL_FX_MS` 900 (the goal's confetti), `GOAL_CARD_MS` 1100 (the ramp card's hold), `GOAL_CARD_FADE_MS` 300, `GOAL_CARD_TOTAL_MS` 1400 (that card all told), `MOVE_STEP_ANIM_MS` 180, then the die's acts (38): `DICE_ACCEL_MS` 320, `DICE_ACUTE_MS` 760, `DICE_SLOWDOWN_MS` 560, `DICE_ACUTE_SLOWDOWN_MS` 420, then the per-roll plan (52): `DICE_PLAN_VERSION` 1, `DICE_PLAN_HUMAN_TOTAL_MS` 3100, `DICE_PLAN_PVE_BOT_TOTAL_MS` 2000, `DICE_PLAN_FLOP_MS` 200, `DICE_PLAN_HUMAN_MAX_FLOPS` 2, `DICE_PLAN_PVE_BOT_MAX_FLOPS` 1, `DICE_PLAN_HUMAN_SPIN_TURNS` 4, `DICE_PLAN_PVE_BOT_SPIN_TURNS` 2; `DICE_SPIN_MIN_MS` 1800, `DICE_SPIN_MAX_MS` 2200, `DICE_FLOP_MS` 620 and `DICE_ROLL_ANIM_MS` 3700 are legacy and no live path draws from them, `GAME_STATE_TTL_S` 10800 (the room's own idle window: the one number no animation reads; the engine's `game:<id>` state, the backend's `match:<id>` record and both chat keys all live this long) |
| [`common/src/clash.constants.ts`](../common/src/clash.constants.ts) | `CLASH_TAP_COUNT` 1.5: one tablet tap is worth this many engine presses, shared by the touch pad and the server-side press clamp; `STARTING_WALL_BREAKER_TOKENS` 1 and `WALL_BREAKER_TOKEN_CAP` 3: the Wall Breaker hand |

**The rule for the folder** is "would someone tune it, and does a second build read it?" Three answers:

- **Shared (above).** Tuning one of these from the lobby or the board changes what both servers do on
  the next build, with no second edit.
- **Mirrored (§18).** Board topology (the 52-step track, the home lane, step 57, the eight safe
  squares, the 15 × 15 grid, four pieces a seat), the Redis and socket names and key shapes,
  `RoomRules` and its clamp, the error codes and the state types. None is a knob: they change only
  with a redesign, and a redesign redraws both sides in the same breath. The mirrored values must stay equal.
- **Local.** Everything with one reader: the engine's bot pacing and its lifecycle windows, the SPA's
  presentation timings, and the room-only chat fallback sizes.


---
---


## Engine


### 1. Engine timing

**Owner:** `backend/app/ludo-engine/src/timing.ts` ⚙️: "every delay the engine owns and no other
build counts". The thirty-two both builds count (the three clash windows, the result scene's acts, the
four card lengths and the receipt's margin, the text-only card, the opt-in capture card's four, the goal
celebration's four, the step animation and the die's six acts with the 3700 ceiling they add up to)
are in `common/src/timing.constants.ts` 📦, so they are absent
from this table.

**Clash QTE**

| Constant | Value | What it decides |
|---|---|---|
| [`CLASH_SWITCH_FIRST_MIN_MS`](../backend/app/ludo-engine/src/timing.ts) | 2000 | earliest first key switch, measured from the press window opening (`countdownDeadline`) |
| [`CLASH_SWITCH_FIRST_MAX_MS`](../backend/app/ludo-engine/src/timing.ts) | 2500 | latest first key switch |
| [`CLASH_SWITCH_GAP_MIN_MS`](../backend/app/ludo-engine/src/timing.ts) | 800 | shortest gap between two switches |
| [`CLASH_SWITCH_GAP_MAX_MS`](../backend/app/ludo-engine/src/timing.ts) | 1100 | longest gap; the worst case (2500 + 1100) still leaves 1.4 s of the press window after the last switch |
| [`CLASH_RESULT_FREEZE_MS`](../backend/app/ludo-engine/src/timing.ts) | 4200 | input-freeze **ceiling**: the longest card (`CLASH_BREACH_RESULT_MS` 4000) plus `CARD_HOLD_MARGIN_MS`, and a client card hold can only shorten it |
| [`CARD_HOLD_MIN_MS`](../backend/app/ludo-engine/src/timing.ts) | 250 | floor for a reported card hold: a client that asks for less is raised to this |
| [`CLASH_SWEEP_GRACE_MS`](../backend/app/ludo-engine/src/timing.ts) | 18000 | outer cleanup bound measured from the clash start |
| [`CLASH_SWEEP_INTERVAL_MS`](../backend/app/ludo-engine/src/timing.ts) | 5000 | cadence of the orphaned-clash sweep |
| [`CLASH_PRESS_CAP_MS`](../backend/app/ludo-engine/src/timing.ts) | 110 | minimum gap between accepted presses per side (≈9/s) |
| [`CLASH_BOT_FAST_MS_BASE`](../backend/app/ludo-engine/src/timing.ts) | 128 | fast profile's interval base: deliberately slightly above `CLASH_PRESS_CAP_MS` |
| [`CLASH_BOT_CASUAL_MS_BASE`](../backend/app/ludo-engine/src/timing.ts) | 135 | casual profile's interval base |
| [`CLASH_BOT_JITTER_MS`](../backend/app/ludo-engine/src/timing.ts) | 30 | random spread added to each bot gap |
| [`CLASH_BOT_FAST_REACTION_MS`](../backend/app/ludo-engine/src/timing.ts) | 400 | fast pause before the first press: recognition plus muscle memory |
| [`CLASH_BOT_CASUAL_REACTION_MS`](../backend/app/ludo-engine/src/timing.ts) | 700 | casual pause before the first press: choice reaction plus the margin a mid-round re-read needs |
| [`CLASH_BOT_REREAD_MS`](../backend/app/ludo-engine/src/timing.ts) | 150 | what a bot pays per letter switch, on top of the profile pause, out of `CLASH_KEYSHIFT_EXTRA_MS`'s slack |
| [`CLASH_KEYSHIFT_EXTRA_MS`](../backend/app/ludo-engine/src/timing.ts) | 1500 | press-window extension the key-shift mutator grants per switch (added to the deadline and to `CLASH_TARGET`'s budget) |

**Turn animation**: `BOT_MOVE_STEP_MS` is the engine's slack over the shared
`MOVE_STEP_ANIM_MS` 📦, because bot turns are paced so their move finishes animating before the next
action fires.

| Constant | Value | What it decides |
|---|---|---|
| [`BOT_MOVE_STEP_MS`](../backend/app/ludo-engine/src/timing.ts) | 220 | the engine's slack over `MOVE_STEP_ANIM_MS` when it schedules a bot turn |
| [`BOT_THINK_MS`](../backend/app/ludo-engine/src/timing.ts) | 500 | flat pause before a bot acts |

**Transport**

| Constant | Value | What it decides |
|---|---|---|
| [`PING_INTERVAL_MS`](../backend/app/ludo-engine/src/timing.ts) | 10000 | Socket.IO ping cadence |
| [`PING_TIMEOUT_MS`](../backend/app/ludo-engine/src/timing.ts) | 15000 | a socket silent this long is dropped |
| [`EVENT_WINDOW_MS`](../backend/app/ludo-engine/src/timing.ts) | 5000 | refill window for the per-socket inbound budget (§9) |
| [`CLASH_EVENT_WINDOW_MS`](../backend/app/ludo-engine/src/timing.ts) | 5000 | refill window for the clash-press bucket (§9) |
| [`CHAT_COOLDOWN_MS`](../common/src/chat.constants.ts) | 2000 | the room channel's send spacing, keyed `gameId:userId` so two tabs share one budget (the lobby's is per socket) 🔗 |

**Lifecycle**

| Constant | Value | What it decides |
|---|---|---|
| [`IDLE_LOBBY_TIMEOUT_MS`](../backend/app/ludo-engine/src/timing.ts) | 300000 (5 min) | an empty PvP lobby is aborted after this |
| [`POST_GAME_TIMEOUT_MS`](../backend/app/ludo-engine/src/timing.ts) | 60000 (1 min) | a finished room is torn down after this |
| [`DISCONNECT_GRACE_MS`](../backend/app/ludo-engine/src/timing.ts) | 45000 | live PvP reconnect window before the seat is pruned |
| [`HOTSEAT_DISCONNECT_GRACE_MS`](../backend/app/ludo-engine/src/timing.ts) | 5000 (5 s) | hotseat's own window: one device drives every seat, a reload rejoins in about a second, and at expiry the room closes itself: so an abandoned local game releases the lobby's lock in seconds instead of holding it for the PvP 45 or the PvE hour |
| [`SINGLE_SOCKET_DISCONNECT_GRACE_MS`](../backend/app/ludo-engine/src/timing.ts) | 3600000 (1 h) | PvE reconnect window (bot-mode, solo seat, nothing to hold up) |

`player-handler/reconnect.ts` arms the disconnect timer at `DISCONNECT_GRACE_MS + 1000` so the deadline is
already past when the callback fires; the stored `reconnectDeadline` still uses the bare constant.

**The room channel**: the caps and the fallback, all in `common/src/chat.constants.ts` 📦, because
the lobby and the room are the same conversation at two sizes and both servers count the same units.

| Constant | Value | What it decides |
|---|---|---|
| [`GAME_CHAT_MAX_LINES`](../common/src/chat.constants.ts) | 1000 | lines the room keeps (`LPUSH` + `LTRIM`); the panel paints the tail, a stored row keeps the whole log |
| [`GAME_CHAT_FALLBACK_LINES`](../common/src/chat.constants.ts) | 400 | lines the fallback re-post keeps when `/api/game/end` refuses the body (413) |
| [`GAME_CHAT_TTL_S`](../common/src/chat.constants.ts) | 10800 (3 h) | the two chat keys' life: `GAME_STATE_TTL_S` itself, imported rather than restated, so the transcript lapses with the room that wrote it |

`CHAT_MAX_CHARS` (300) and the `chatLength` helper (trim first, then count UTF-16 units) are shared
with the lobby as well, so the two channels refuse the same line at the same length and paint the same
`n / 300`. The lobby's transcript is `CHAT_HISTORY` = 500 rows 📦 (`LPUSH` + `LTRIM` per line; the SPA's
store trims its ring to the same value), against the room's `GAME_CHAT_MAX_LINES` = 1000: the lobby's
list is the public front page, the room's is the match's log. The dock's plate and the in-game compact
slot are feeds only: they paint the newest `SCREEN_PREVIEW_LINES` / `PREVIEW_LINES`, nothing is trimmed
there.


### 2. Clash rules

**Owners:** `backend/app/ludo-engine/src/clash.ts` ⚙️ (keys, target, odds) and `clash-pace.ts` ⚙️
(bot pacing), with the windows in §1.

| Constant | Value | What it decides |
|---|---|---|
| [`CLASH_TARGET`](../backend/app/ludo-engine/src/clash.ts) | 42 | presses that end a round immediately; if neither side reaches it, the press deadline compares the counts. The client's bar is 4 px per press (168 px) |
| [`CLASH_TAP_COUNT`](../common/src/clash.constants.ts) | 1.5 | most one accepted press may be worth; the touch pad sends this same shared value |
| [`ATTACKER_KEYS`](../backend/app/ludo-engine/src/clash.ts) | `u i o h j k b n m` | the attacker's 3×3 grid (right-hand block) |
| [`DEFENDER_KEYS`](../backend/app/ludo-engine/src/clash.ts) | `q w e a s d z x c` | the defender's 3×3 grid (left-hand block); disjoint from the attacker's |
| [`CLASH_BOT_FAST_VS_HUMAN`](../backend/app/ludo-engine/src/clash.ts) | 0.25 | odds a bot side draws the fast profile against a human seat |
| [`CLASH_BOT_FAST_VS_BOT`](../backend/app/ludo-engine/src/clash.ts) | 0.5 | odds against another bot (coin flip decides who is fast) |
| [`CLASH_BOT_PRESS_TARGETS`](../backend/app/ludo-engine/src/clash-pace.ts) | fast 38, casual 33 | presses a bot side makes, counted **including** its reaction pause |
| [`CLASH_BOT_REACTION_MS`](../backend/app/ludo-engine/src/clash-pace.ts) | fast 400, casual 700 | the pause, one constant per profile (re-exported from §1) |
| [`CLASH_BOT_RAMP`](../backend/app/ludo-engine/src/clash-pace.ts) | 1.25, 1.15, 1.07 | the first three mash gaps are stretched so a bot does not open like a metronome |
| [`CLASH_BOT_TAIL_GUARD_MS`](../backend/app/ludo-engine/src/clash-pace.ts) | 100 | the last press lands this far inside the window, before the deadline resolver reads the meters |
| [`CLASH_BOT_STUMBLE_CHANCE`](../backend/app/ludo-engine/src/clash-pace.ts) | 0.03 | casual-only chance of one long gap |
| [`CLASH_BOT_STUMBLE_MIN_MS`](../backend/app/ludo-engine/src/clash-pace.ts) / `MAX_MS` | 150 / 250 | the drawn length of that gap (taken from the jitter budget, never from the press count) |

The scheduling shape is fixed: reaction pause (constant) → `presses - 1` gaps of `base × ramp` plus
`0..CLASH_BOT_JITTER_MS`. If the drawn gaps would overrun the window, only the jitter is scaled down
(never the base and never the count), so the 38th (or 33rd) press always lands inside
`CLASH_PRESS_MS`.

**Bot ownership:** a bot side handles its own presses directly against the store, so it bypasses
`CLASH_PRESS_CAP_MS`. The 128 ms base sits above that cap so the day bots are routed through the
capped path they lose nothing.


### 3. Board rules

**Owners:** `backend/app/ludo-engine/src/board-mapper.ts` ⚙️ (safe squares, colour offsets),
`move-validator.ts` ⚙️ (base exit, overshoot, blockades), `engine.ts` ⚙️ (six streak, goal, win) and
`types.ts` ⚙️ (the starting hand is shared, see below). The client mirrors the track geometry in
`frontend/src/game/boardGeometry.ts` 🖥️ (§15).

| Constant / rule | Value | What it decides |
|---|---|---|
| [`SAFE_TRACK_POSITIONS`](../backend/app/ludo-engine/src/board-mapper.ts) | `1, 9, 14, 22, 27, 35, 40, 48` | the eight protected squares on the shared loop (start squares + star squares); no capture lands there and a stack there is not a blockade |
| [Track length](../backend/app/ludo-engine/src/board-mapper.ts) | 52 | shared loop, position 1–52 |
| [Steps](../backend/app/ludo-engine/src/types.ts) | `0` base, `1–51` track, `52–56` home lane, `57` goal | a piece's `step` is its whole journey; `0` also means "on the track at the start square" after a base exit |
| [Colour offsets](../backend/app/ludo-engine/src/board-mapper.ts) | red 0, green 13, yellow 26, blue 39 | `trackPos = ((step + offset - 1) % 52) + 1` |
| [Home lane](../backend/app/ludo-engine/src/types.ts) | 5 cells per colour | `step 52..56` → the colour's lane; each colour's lane is the red one rotated by its quarter |
| [Goal](../backend/app/ludo-engine/src/move-validator.ts) | step 57 | exactly 57: a roll that would pass it is not a legal move (`to > 57` is skipped) |
| [Base exit](../backend/app/ludo-engine/src/move-validator.ts) | die 6, or any roll with `freeExit` on | a normal 6 exits to step 1, the colour's start square; with free exit on, the roll itself is the landing step (`to = diceValue`) |
| [Six streak](../backend/app/ludo-engine/src/engine.ts) | 3 | a third consecutive 6 forfeits the turn (`consecutiveSixes >= 3`); every other 6 grants a bonus roll |
| [Blockade](../backend/app/ludo-engine/src/board-mapper.ts) | 2+ same-colour pieces on one non-safe track square | opponents cannot cross or land on it; the owner is unaffected |
| [Win](../backend/app/ludo-engine/src/engine.ts) | 4 pieces at step 57 | `all(step === 57)` → `game_ended` with `resultDetail: 'four_pieces'` |
| [`LOG_CAP`](../backend/app/ludo-engine/src/types.ts) | 30 | lines the engine keeps in `state.log` (and the client draws); the oldest are dropped on write |

The Wall Breaker hand (`STARTING_WALL_BREAKER_TOKENS` 1 and `WALL_BREAKER_TOKEN_CAP` 3) is a
balance knob the SPA also draws (one glyph slot per possible token), so it is declared in
`common/src/clash.constants.ts` 📦 rather than here. The board rules in this table are topology:
they change only with a board redesign, which moves both drawings, so they stay mirrored (§18).
`LOG_CAP` is separate: it bounds the stored log without changing with the board.

The Wall Breaker token buys one landing on a wall the roll reaches **exactly**: never a
crossing: and a wall break that is declined leaves the token in hand.


### 4. Bot valuation

**Owner:** `backend/app/ludo-engine/src/bot.ts` ⚙️: one score scale, so every candidate move on a
turn is comparable.

| Constant | Value | What it decides |
|---|---|---|
| [`CAPTURE_CREDIT`](../backend/app/ludo-engine/src/bot.ts) | 7000 | a FREE capture (a lone defender, a mixed pair, or any capture with clash mode off); no positional bonus is added on top |
| [`BOT_WALL_BREAK_VALUE`](../backend/app/ludo-engine/src/bot.ts) | 2000 | the base a token-priced wall break is priced against: `2000 × pct / 100`, an integer because the base is a multiple of 100 |
| [`BOT_RISK_LAST_TOKEN`](../backend/app/ludo-engine/src/bot.ts) | 30 | the appetite at exactly one token: 600, slightly above the 570 a plain advance tops out at |
| [`BOT_RISK_RESERVE`](../backend/app/ludo-engine/src/bot.ts) | 60 | the appetite at two tokens: 1200, above a safe-zone entry (980) and a jail exit (1160) |
| [`BOT_SURPLUS_UPLIFT`](../backend/app/ludo-engine/src/bot.ts) | 18 | added to the reserve at the cap: 78% is 1560, exactly a home entry, which the tie rule resolves towards the token-free move |
| [`JAIL_EXIT_BONUS`](../backend/app/ludo-engine/src/bot.ts) | 1000 | extra on a 6 that leaves the base, so that exit outranks every positional move except a home entry |
| [Home entry (inline)](../backend/app/ludo-engine/src/bot.ts) | +1000 | landing in the home lane |
| [Safe-zone landing (inline)](../backend/app/ludo-engine/src/bot.ts) | +500 | only when entering a safe square from the track |
| [Progress (inline)](../backend/app/ludo-engine/src/bot.ts) | `to × 10` | distance along the journey |
| [Base exit (inline)](../backend/app/ludo-engine/src/bot.ts) | +100 | any move out of the base |
| [`roll.totalMs`](../backend/app/ludo-engine/src/bot.ts) | 3100 / 2000 ms | the exact plan the bot waits out after its roll before moving: the same instant every client lands on, never a flat guess |

No positional move scores above 1560, which is why a token-priced wall break is a decision rather than
a formality: 600 beats a plain advance, 1200 also beats a safe zone and a jail exit, and 1560 only ties
a home entry. The personality is added to the three baselines at once: `BOT_FAST_RATE_BASE` 25 and a
signed 0-5 modifier, rolled once per bot seat in `backend/src/match/bot-profile.ts` and stored on the
seat as `player<N>_botFastRate` / `_botSlowRate` / `_botRiskLastToken` / `_botRiskReserve`. The worked
values are in [`ludo-engine/Ludo-engine-bot-module.md`](ludo-engine/Ludo-engine-bot-module.md).


---
---


## Backend


### 5. Auth lifetimes and passwords

**Owners:** `backend/src/auth/auth.constants.ts` 🗄️ (the tunable block and JWT scopes),
`auth.controller.ts` 🗄️ (cookies), `auth.module.ts` 🗄️ (JWT lifetime), `auth.service.ts` 🗄️ (hashing),
`session.service.ts` 🗄️ (refresh rotation), `twofactor.service.ts` 🗄️ (challenge state) and
`dto/password.rules.ts` 🗄️ (password policy).

**Links, codes and the login ladder**: `AUTH`, one object, edited in one place.

| Constant | Value | What it decides |
|---|---|---|
| [`AUTH.verifyTokenTtlS`](../backend/src/auth/auth.constants.ts) | 86400 (24 h) | signup verification link (Redis `verify:`) |
| [`AUTH.resetTokenTtlS`](../backend/src/auth/auth.constants.ts) | 3600 (1 h) | password-reset link (Redis `reset:`) |
| [`AUTH.changeTokenTtlS`](../backend/src/auth/auth.constants.ts) | 900 (15 min) | email-change link (Redis `emailchange:`) |
| [`AUTH.maxEmailChangesPerHour`](../backend/src/auth/auth.constants.ts) | 3 | email-change requests per user per hour |
| [`AUTH.challenge.ttlS`](../backend/src/auth/auth.constants.ts) | 300 (5 min) | a 2FA login code (Redis `2fa:`) |
| [`AUTH.challenge.maxAttempts`](../backend/src/auth/auth.constants.ts) | 5 | wrong codes before the challenge is burned |
| [`AUTH.challenge.resendWindowS`](../backend/src/auth/auth.constants.ts) | 3600 (1 h) | window of the per-user resend cap (`2fa:rl:<userId>`) |
| [`AUTH.challenge.maxResends`](../backend/src/auth/auth.constants.ts) | 3 | resends allowed in that window |
| [`AUTH.loginLockout.windowS`](../backend/src/auth/auth.constants.ts) | 900 (15 min) | failures older than this start the counter again |
| [`AUTH.loginLockout.softLimit`](../backend/src/auth/auth.constants.ts) | 5 | failures at which each attempt starts costing time |
| [`AUTH.loginLockout.hardLimit`](../backend/src/auth/auth.constants.ts) | 10 | failures at which the identifier is refused outright |
| [`AUTH.loginLockout.hardLockS`](../backend/src/auth/auth.constants.ts) | 900 (15 min) | how long that refusal lasts; it equals the window and remains a separate setting |
| [`AUTH.loginLockout.maxDelayS`](../backend/src/auth/auth.constants.ts) | 30 | ceiling on the per-attempt delay |
| [`MAX_DELAY_STEPS`](../backend/src/auth/login-lockout.service.ts) | 5 | `min(2^n, 30) s` stops growing here (2, 4, 8, 16, then 30 s) |

The count is keyed by `sha256(lowercased identifier)` in `login:fail:<hash>`, never the identifier
itself, and an identifier that never existed is counted and delayed identically.

**Tokens and cookies**

| Constant | Value | What it decides |
|---|---|---|
| [JWT lifetime (`auth.module.ts`)](../backend/src/auth/auth.module.ts) | `'15m'` | access token expiry |
| [`ACCESS_COOKIE`](../backend/src/auth/auth.constants.ts) | `'token'` | access-token cookie name |
| [`ACCESS_MAX_AGE_MS`](../backend/src/auth/auth.controller.ts) | 900000 (15 min) | its `maxAge` |
| [`REFRESH_COOKIE`](../backend/src/auth/auth.controller.ts) | `'refresh_token'` | refresh-token cookie name |
| [`REFRESH_PATH`](../backend/src/auth/auth.controller.ts) | `'/api/auth'` | its path scope: sent nowhere else |
| [`REFRESH_MAX_AGE_MS`](../backend/src/auth/auth.controller.ts) | 604800000 (7 days) | its `maxAge` |
| [`REFRESH_TTL_S`](../backend/src/auth/session.service.ts) | 604800 | the Redis lifetime of `refresh:<sha256>` and the session set |
| [`REUSE_GRACE_MS`](../backend/src/auth/session.service.ts) | 15000 | a consumed token presented again this soon is the two-tab race, not theft; older replays revoke every session |
| [`SALT_ROUNDS`](../backend/src/auth/auth.shared.ts) | 10 | bcrypt cost for passwords |
| [`TOKEN_ISSUER`](../backend/src/auth/auth.constants.ts) | `ft_transcendence` | `iss` on every token |
| [`SESSION_TOKEN_AUDIENCE`](../backend/src/auth/auth.constants.ts) | `ft_transcendence-api` | audience a session token carries |
| [`OAUTH_LINK_AUDIENCE`](../backend/src/auth/auth.constants.ts) | `oauth-link` | audience of the short-lived OAuth-link token |
| [`OAUTH_LINK_TTL`](../backend/src/auth/auth.constants.ts) | `'10m'` | that token's lifetime |

**Password policy**: mirrored client-side in `frontend/src/validatePassword.ts` 🖥️ (same five values,
§18).

| Constant | Value | What it decides |
|---|---|---|
| [`PASSWORD_MIN`](../backend/src/auth/dto/password.rules.ts) | 12 | shortest accepted password |
| [`PASSWORD_MAX`](../backend/src/auth/dto/password.rules.ts) | 72 | longest accepted password (bcrypt ignores bytes past 72) |
| [`PASSWORD_REGEX`](../backend/src/auth/dto/password.rules.ts) | `^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$` | lowercase, uppercase, digit and special character |
| [`PASSWORD_MESSAGE`](../backend/src/auth/dto/password.rules.ts) | "password must be 12+ characters with an uppercase letter, a lowercase letter, a number, and a special character" | the English fallback when no code applies |

A 2FA code is 6 digits: `randomInt(0, 1_000_000)` padded to 6, stored as a SHA-256 hash with an
attempt counter.

`twofactor.service.ts` re-binds these under local names (`VERIFY_TOKEN_TTL_S`, `RESET_TOKEN_TTL_S`,
`CHANGE_TTL_S`, `CODE_TTL_S`, `MAX_ATTEMPTS`, `RESEND_WINDOW_S`, `MAX_RESENDS`), and
`login-lockout.service.ts` does the same (`FAIL_WINDOW_S`, `SOFT_LIMIT`, `HARD_LIMIT`, `HARD_LOCK_S`,
`MAX_DELAY_MS`). The numbers live in `AUTH`; only the names are per-service.

**Email shape (client-side):** `EMAIL_REGEX` in `frontend/src/validateEmail.ts` is
`^[^\s@]+@[^\s@]+\.[^\s@]+$`. The server validates with class-validator's `@IsEmail` (mapped to
`VALIDATION_EMAIL_FORMAT`), so the two are deliberately not the same expression: the client catches a
typo early, the server is authoritative.


### 6. CSRF, bot and token shapes

**Owners:** `backend/src/common/csrf.ts` 🗄️, `backend/src/common/botname-enforce.ts` 🗄️,
`match/engine-token.util.ts` 🗄️, `match/guest-token.util.ts` 🗄️, and the engine's copies in
`socket/auth.ts` ⚙️.

| Constant | Value | What it decides |
|---|---|---|
| [`CSRF_COOKIE`](../backend/src/common/csrf.ts) / `CSRF_HEADER` | `csrf_token` / `x-csrf-token` | the double-submit pair 🔗 (the SPA reads the cookie in `api.ts`) |
| [`TOKEN_TTL_MS`](../backend/src/common/csrf.ts) | 604800000 (7 days) | CSRF cookie lifetime; rotating `JWT_SECRET` invalidates outstanding tokens |
| [`MUTATING`](../backend/src/common/csrf.ts) | `POST PUT PATCH DELETE` | methods that must present the token |
| [`ENGINE_CALLBACKS`](../backend/src/common/csrf.ts) | `/api/game/end`, `/api/game/:id/started`, `/api/game/:id/abandon` | the three key-authenticated callbacks CSRF exempts |
| [CSRF nonce](../backend/src/common/csrf.ts) | 18 random bytes | `nonce.signature`, HMAC-SHA256 base64url, key derived from `JWT_SECRET` |
| [`BOT_PREFIX`](../backend/src/common/botname-enforce.ts) | `bot-` | a bot seat's user id; `bot-<color>` is the identity, and the seat's kind is its `player<N>_isBot` flag, never the prefix 🔗 (engine copy in `socket/auth.ts`, minting only) |
| [Reserved bot name](../backend/src/common/botname-enforce.ts) | `^bot[-\s_]` | a human username or display name may not start with `bot`, `bot-`, `bot ` or `bot_` |
| [`GUEST_TOKEN_PREFIX`](../backend/src/match/guest-token.util.ts) | `g_` | guest socket tokens live in their own namespace 🔗 (engine copy in `socket/auth.ts`) |
| [`GUEST_TOKEN_TTL_S`](../backend/src/match/guest-limit.service.ts) | 3600 (1 h) | lifetime of one guest token record (Redis `guesttok:<hash>`) |
| [`ENGINE_TOKEN_AUDIENCE`](../backend/src/match/engine-token.util.ts) | `ludo-engine` | audience of every engine match token 🔗 (engine `socket/auth.ts`) |
| [`ENGINE_TOKEN_TTL`](../backend/src/match/engine-token.util.ts) | `'24h'` | engine match-token lifetime |
| [CSRF origin allow-list](../backend/src/common/origin.ts) | `FRONTEND_URL`, `NGROK_FRONTEND_URL`, `http://localhost:5173`, `http://127.0.0.1:5173`, and `https://LAN_IP:8443` when `LAN_IP` is set | origins a mutating request may come from (its own host is always allowed). The engine's socket handshake has its own list from `CORS_ORIGIN` |
| [Engine backend URL](../backend/app/ludo-engine/src/socket/auth.ts) | `BACKEND_URL` default `http://backend:3000` | where the engine posts `/api/game/end`, `/api/game/:id/started` and `/api/game/:id/abandon` |


### 7. Route rate limits

**Owners:** `backend/src/common/throttles.ts` 🗄️ (one table per controller, so every route is counted
auditable) and `backend/src/app.module.ts` 🗄️ (the global backstop). Caps are **per client IP**, not per
account; the per-account ladders are §5 and §8.

**Global:** 300 requests / 60 s, applied by `CodedThrottlerGuard` to every route. Every mutating route
overrides it with a row below; reads fall back to it.

**Auth: `auth.controller.ts`**

| Key | Limit | Window |
|---|---|---|
| [`register`](../backend/src/common/throttles.ts) | 5 | 1 h |
| [`resendVerification`](../backend/src/common/throttles.ts) | 3 | 1 h |
| [`login`](../backend/src/common/throttles.ts) | 5 | 1 min |
| [`twoFactorVerify`](../backend/src/common/throttles.ts) | 5 | 1 min |
| [`twoFactorResend`](../backend/src/common/throttles.ts) | 5 | 1 h |
| [`refresh`](../backend/src/common/throttles.ts) | 30 | 1 min |
| [`forgotPassword`](../backend/src/common/throttles.ts) | 3 | 1 h |
| [`resetPassword`](../backend/src/common/throttles.ts) | 5 | 15 min |
| [`updateProfile`](../backend/src/common/throttles.ts) | 10 | 1 h |
| [`resendEmailChange`](../backend/src/common/throttles.ts) | 5 | 1 h |
| [`changePassword`](../backend/src/common/throttles.ts) | 5 | 1 h |
| [`deleteAccount`](../backend/src/common/throttles.ts) | 5 | 1 h |

**Friends: `friends.controller.ts`**

| Key | Limit | Window |
|---|---|---|
| [`request`](../backend/src/common/throttles.ts) | 20 | 1 min |
| [`accept`](../backend/src/common/throttles.ts) / `decline` / `remove` | 30 | 1 min |
| [`block`](../backend/src/common/throttles.ts) / `unblock` / `invite` | 20 | 1 min |
| [`dismissInvite`](../backend/src/common/throttles.ts) | 60 | 1 min |

**Match: `match.controller.ts`** (the two engine callbacks are key-authenticated and deliberately
unthrottled here)

| Key | Limit | Window |
|---|---|---|
| [`pvpInvite`](../backend/src/common/throttles.ts) / `pve` / `create` | 10 | 1 min |
| [`join`](../backend/src/common/throttles.ts) / `inviteFriend` | 20 | 1 min |
| [`guest`](../backend/src/common/throttles.ts) | 20 | 1 min |
| [`ready`](../backend/src/common/throttles.ts) / `rejoin` | 60 | 1 min |
| [`exit`](../backend/src/common/throttles.ts) / `abort` | 30 | 1 min |

**Notifications / user / achievements**

| Key | Limit | Window |
|---|---|---|
| [`notifications.markRead`](../backend/src/notification/notification.controller.ts) | 120 | 1 min |
| [`notifications.markAllRead`](../backend/src/notification/notification.controller.ts) (also the batch `POST /api/notifications/read`) | 30 | 1 min |
| [`user.avatarUpload`](../backend/src/common/throttles.ts) / `avatarDelete` | 10 | 1 h |
| [`achievements.check`](../backend/src/common/throttles.ts) | 30 | 1 h |

**Edge limits: `nginx/conf/nginx.conf` + `app.inc`** (one layer out; `429` is returned before the
request reaches NestJS)

| Zone | Rate | Burst | Protects |
|---|---|---|---|
| [`login`](../nginx/conf/nginx.conf) | 5 r/min | 5 | `POST /api/auth/login` |
| [`refresh`](../nginx/conf/nginx.conf) | 30 r/min | 15 | `POST /api/auth/refresh` |
| [`auth`](../nginx/conf/nginx.conf) | 60 r/min | 20 | every other `/api/auth/` route |
| [`guest`](../nginx/conf/nginx.conf) | 10 r/min | 5 | `POST /api/match/guest` |
| [`leaderboard`](../nginx/conf/nginx.conf) | 30 r/min | 20 | `GET /api/leaderboard` |
| [`api`](../nginx/conf/nginx.conf) | 600 r/min | 100 | everything else under `/api/` |
| [`conn`](../nginx/conf/nginx.conf) | n/a | 100 (direct listener) / 30 (tunnel listener) | simultaneous connections per client |

**Edge transport:** `client_max_body_size 3M` (the avatar limit is 2 MiB, §9), TLS 1.2 floor on both
listeners, `Strict-Transport-Security: max-age=31536000` (one year; `includeSubDomains` only on the
direct listener, because the tunnel's host is an ngrok domain).


### 8. Guest budgets

**Owners:** `backend/src/match/guest-limit.service.ts` 🗄️: "the whole knob block, edit here, nowhere
else": mirrored in part by the engine in `backend/app/ludo-engine/src/redis.ts` ⚙️, which writes the
counters and decides no limit.

| Constant | Value | What it decides |
|---|---|---|
| [`GUEST_LIMITS.windowS`](../backend/src/match/guest-limit.service.ts) | 21600 (6 h) | how far back the per-address counters look 🔗 (engine `GUEST_ABORT_WINDOW_S`) |
| [`GUEST_LIMITS.mintSoftLimit`](../backend/src/match/guest-limit.service.ts) | 10 | mints past which each call costs the caller time |
| [`GUEST_LIMITS.mintHardLimit`](../backend/src/match/guest-limit.service.ts) | 40 | mints past which the address is refused (`GUEST_LIMITED`, 429) |
| [`GUEST_LIMITS.abortWeight`](../backend/src/match/guest-limit.service.ts) | 2 | what one abort costs against the mint budget (an abort burns a room, a socket and bot timers) |
| [`GUEST_LIMITS.maxConcurrent`](../backend/src/match/guest-limit.service.ts) | 3 | live guest rooms per address |
| [`GUEST_LIMITS.maxLiveRooms`](../backend/src/match/guest-limit.service.ts) | 50 | live guest rooms, all addresses (`GUEST_CAPACITY`, 429) |
| [`GUEST_LIMITS.maxDelayS`](../backend/src/match/guest-limit.service.ts) | 30 | ceiling on the per-call delay |
| [`GUEST_LIMITS.liveTtlS`](../backend/src/match/guest-limit.service.ts) | 3600 (1 h) | self-heal TTL for the concurrency counters |
| [`GUEST_LIMITS.tokenTtlS`](../backend/src/match/guest-limit.service.ts) | 3600 (1 h) | lifetime of one guest token record (`GUEST_TOKEN_TTL_S`, §6) |
| [`MAX_DELAY_STEPS`](../backend/src/match/guest-limit.service.ts) | 5 | `min(2^n, 30) s`, the login ladder verbatim |
| [`GUEST_ROOMS_LIVE`](../backend/src/match/guest-limit.service.ts) | `guest:rooms:live` | the one non-per-address ceiling 🔗 (engine copy) |
| [Counter keys](../backend/src/match/guest-limit.service.ts) | `guest:mint:<hash>`, `guest:abort:<hash>`, `guest:live:<hash>` | `<hash>` is `sha256(ip)`, so a Redis dump holds no addresses |

The delay ladder is the same shape as login: `min(2^n, 30) s` for the n-th mint past the soft limit
(2, 4, 8, 16, then 30 s), and a refused caller is refused **before** any delay or counter write.
Reservations are taken before the room exists and given back with a Lua script that never leaves a
counter below zero.


### 9. Transport, presence and storage

**Engine: `socket/server.ts` and `socket/auth.ts`** ⚙️

| Constant | Value | What it decides |
|---|---|---|
| [`MAX_EVENT_BYTES`](../backend/app/ludo-engine/src/socket/server.ts) | 65536 (64 KiB) | largest inbound event Socket.IO buffers and parses (OWASP guidance; the join payload is a few KiB) |
| [`MAX_SOCKETS_PER_USER`](../backend/app/ludo-engine/src/socket/handshake-auth.ts) | 4 | sockets one account may hold: one per device, one stale during a refresh, one clash pipe, one slack |
| [`EVENT_LIMIT`](../backend/app/ludo-engine/src/socket/server.ts) | 20 | inbound events per socket per `EVENT_WINDOW_MS` (5 s, §1); a loop or flood closes the socket |
| [`CLASH_EVENT_LIMIT`](../backend/app/ludo-engine/src/socket/server.ts) | 125 | presses per socket per `CLASH_EVENT_WINDOW_MS` (5 s); a mash at `CLASH_PRESS_CAP_MS` is ~9/s per side, so this bucket exists to keep the shared one from closing a racing socket |
| [`GUEST_EVENTS`](../backend/app/ludo-engine/src/socket/auth.ts) | 11 names | the entire event surface a guest socket may drive: `join_game`, `roll_dice`, `dice_tapped`, `move_piece`, `skip_wall_breaker`, `arm_wall_breaker`, `clash_card_hold`, `clash_input`, `leave_game`, `end_game`, `disconnect` |
| [`cardId`](../backend/app/ludo-engine/src/socket/server.ts) shape (inline) | 1–64 chars | `clash_card_hold` refuses anything else |

**Backend: presence, notifications, avatars, listings** 🗄️

| Constant | Value | What it decides |
|---|---|---|
| [`PRESENCE_TTL_S`](../backend/src/presence/presence.constants.ts) | 45 | how long `presence:<userId>` and `presence:conns:<userId>` live without a refresh; the session socket refreshes both every 20 s, and the socket's own ping/pong (20 s + 20 s) detects a dead peer first |
| [`PRESENCE_REFRESH_MS`](../backend/src/presence/presence.constants.ts) | 20000 | the server-side refresh of one live connection's row and set membership |
| [`PRESENCE_COUNT_COALESCE_MS`](../backend/src/presence/presence.constants.ts) | 5000 | `presence:count` publishes at most once per window (the count is a SCAN) |
| [`UNREAD_CAP`](../backend/src/notification/notification.service.ts) | 60 | unread entries per account; the write trims the oldest past it, in the same Lua script, and the client's panel and its batch-read id list use the same bound |
| [`NOTIFICATION_TTL_S`](../backend/src/notification/notification.service.ts) | 1209600 (14 days) | TTL on `notif:<userId>` and `notif:<userId>:unread`, refreshed on every write |
| [Avatar upload](../backend/src/user/user.controller.ts) | 2 MiB (`2 * 1024 * 1024`) | largest accepted avatar; nginx allows 3 MiB so the API, not the proxy, answers |
| [Avatar signatures](../backend/src/avatar/image-signature.util.ts) | PNG, JPEG, GIF, WebP | the magic bytes checked at offset 0 (and 8 for WebP) before a byte is stored |
| [Leaderboard page](../backend/src/leaderboard/leaderboard.controller.ts) | default 20, cap 100 | `limit` is clamped to `min(limit, 100)` |
| [Game-history page](../backend/src/user/user.controller.ts) | default 20, cap 100 | same clamp on `GET /api/user/:username/games` |
| [Redis `SCAN`](../backend/src/presence/presence.service.ts) | `COUNT 100` | every prefix scan (rooms, guests, online count) |
| [Invite code](../backend/src/match/match.creator.service.ts) | 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` | join code; no `I`, `O`, `0` or `1` |

**Engine Redis TTLs** ⚙️ / 🗄️

| Key | TTL | Set by |
|---|---|---|
| [`game:<gameId>`](../backend/app/ludo-engine/src/redis.ts) (state hash) | 10800 (3 h) | `redis.ts` on every save, from `GAME_STATE_TTL_S` |
| [`match:<gameId>`](../backend/app/ludo-engine/src/redis.ts) (room hash) | 10800 (3 h) | `match.creator.service.ts` at create, from the same constant |
| [`match:<gameId>`](../backend/app/ludo-engine/src/redis.ts) after an abort | 3600 (1 h) | `redis.ts`, so the room drops out of open-room listings sooner |
| [`guesttok:<hash>`](../backend/app/ludo-engine/src/redis.ts) | 3600 (1 h) | `GUEST_TOKEN_TTL_S` (§8) |

**Statuses matched literally:** an engine seat status of `exited` (`TERMINAL_SEAT_STATUSES`) means the
seat can never be rejoined; a match status of `ABORTED` or `ENDED` (`ENDED_MATCH_STATUSES`) means the
room is over. Both readers fail open: an unreadable state never hides a seat or a room.

**Ports and defaults** (compose publishes the first four on loopback only)

| Service | Port | Where it is fixed |
|---|---|---|
| Backend HTTP | 3000 | [`main.ts`](../backend/src/main.ts) `app.listen(3000)` |
| Engine HTTP + WebSocket | 3001 | [`index.ts`](../backend/app/ludo-engine/src/index.ts) `PORT` (default `3001`), compose `ENGINE_PORT` |
| Redis | 6479 | [`redis-client.ts`](../backend/src/common/redis-client.ts) `REDIS_PORT` default |
| Postgres | 5432 | [compose.yaml](../compose.yaml) `127.0.0.1:5432` |
| nginx HTTPS (direct) | 443, published 8443 | [`nginx.conf`](../nginx/conf/nginx.conf) listener `443 ssl` |
| nginx HTTPS (tunnel) | 444, published 8444 | [`nginx.conf`](../nginx/conf/nginx.conf) listener `444 ssl` |
| SPA dev server | 8080 for Docker and `npm run dev` | [`vite.config.ts`](../frontend/vite.config.ts) `server.port`, compose `frontend-dev` |


### 10. Scoring and achievements

**Rating: `backend/src/common/scoring.ts`** 🗄️

| Constant | Value | What it decides |
|---|---|---|
| [`POINTS_PER_PIECE`](../backend/src/common/scoring.ts) | 2 | rating per piece that reached the goal (half in PvE) |
| [`WIN_BONUS_PIECE`](../backend/src/common/scoring.ts) | 1 | extra "piece" for the winner, added before the per-piece rate |

`ratingDeltaFor` = `(piecesInGoal + (rank === 1 ? 1 : 0)) × (PVE ? 1 : 2)`. Only `PVP` and `PVE` are
rated (`RATED_GAME_TYPES` in `achievements.service.ts`).

**Achievements: `backend/src/achievements/achievements.registry.ts`** (🗄️): 16 rows, the authoritative
list; the client dashboard mirrors the same keys and thresholds in `pages/Profile/Profile.tsx` 🖥️.

| Key | Type | Target | Counts |
|---|---|---|---|
| [`achFirstBlood`](../backend/src/achievements/achievements.registry.ts) | lifetime | 1 | wins |
| [`achOnFire`](../backend/src/achievements/achievements.registry.ts) | lifetime | 2 | win streak |
| [`achDiceMaster`](../backend/src/achievements/achievements.registry.ts) | lifetime | 3 | wins |
| [`achBabySteps`](../backend/src/achievements/achievements.registry.ts) | lifetime | 1 | PvE wins |
| [`achTheDiceLoveMe`](../backend/src/achievements/achievements.registry.ts) | lifetime | 3 | PvE wins |
| [`achTactician`](../backend/src/achievements/achievements.registry.ts) | lifetime | 5 | wins |
| [`achMaster`](../backend/src/achievements/achievements.registry.ts) | lifetime | 8 | wins |
| [`achGrandBotMaster`](../backend/src/achievements/achievements.registry.ts) | lifetime | 12 | wins |
| [`achWorldChampion`](../backend/src/achievements/achievements.registry.ts) | lifetime | 15 | wins |
| [`achft_Transcendence`](../backend/src/achievements/achievements.registry.ts) | lifetime | 10 | PvP wins |
| [`achLoveTheMachine`](../backend/src/achievements/achievements.registry.ts) | lifetime | 3 | consecutive PvE games (any outcome) |
| [`achSpeedDemon`](../backend/src/achievements/achievements.registry.ts) | per-game | 1 | a win in under 30 min (`30 * 60 * 1000`) |
| [`achUnstoppable`](../backend/src/achievements/achievements.registry.ts) | per-game | 3 | pieces captured |
| [`achSteadyDefender`](../backend/src/achievements/achievements.registry.ts) | per-game | 2 | clashes defended and won |
| [`achMercilessAttacker`](../backend/src/achievements/achievements.registry.ts) | per-game | 2 | clashes attacked and won |
| [`achTearDownThisWall`](../backend/src/achievements/achievements.registry.ts) | per-game | 2 | Wall Breaker breaks (walls of 2+ torn down) |


### 11. Friends

**Owner:** `backend/src/friends/friendship-pair.ts` 🗄️: pure predicates, so friends, match and
presence share one definition without circular dependencies.

| Constant | Value | What it decides |
|---|---|---|
| [`PENDING_TTL_MS`](../backend/src/friends/friendship-pair.ts) | 86400000 (24 h) | an unanswered request reads as `none` after this, and the sender may ask again |
| [`DECLINE_COOLDOWN_MS`](../backend/src/friends/friendship-pair.ts) | 3600000 (1 h) | a declined direction blocks re-requests for this long |


---
---


## Frontend


### 12. Theme and palette

**Owners:** `frontend/src/theme.ts` 🖥️ (the seat colours and the data constants - `COL`, `SEAT_COLORS`,
`BOARD_QUADRANTS`, `COLOR_KEYS`, `BOT_POOL`, `STATUS_STYLE`; its data constants),
`frontend/src/styles/themes/*/theme.css` 🎨 (the design tokens, one table per era), `frontend/src/game/ClashOverlay/ClashOverlay.tsx` 🖥️
(clash plate colours).

**Player colours: `COL`**: the one place a Ludo colour is defined; `base` fills a piece, `dark` is the
shade used for piece depth, `yard` is the dim home-quadrant fill.

| Pair | `base` | `dark` | `yard` |
|---|---|---|---|
| [red](../frontend/src/theme.ts) | `#ff007f` | `#a00050` | `rgba(255, 0, 127, 0.15)` |
| [green](../frontend/src/theme.ts) | `#00ff88` | `#009950` | `rgba(0, 255, 136, 0.15)` |
| [yellow](../frontend/src/theme.ts) | `#ffe600` | `#998a00` | `rgba(255, 230, 0, 0.15)` |
| [blue](../frontend/src/theme.ts) | `#00f0ff` | `#009099` | `rgba(0, 240, 255, 0.15)` |

| Constant | Value | What it decides |
|---|---|---|
| [`SEAT_COLORS`](../frontend/src/theme.ts) | `blue, red, green, yellow` | the turn order, and only that: a seat holds whatever colour it claimed, so this is not a seat→colour map. It is also the engine's `SLOT_COLORS` rotation and the source of the picker's numerals |
| [`BOARD_QUADRANTS`](../frontend/src/theme.ts) | `red, green, blue, yellow` | the picker's 2×2 in board-quadrant order (row-major: red and green on top, blue and yellow below). Display geometry only: turn order is `SEAT_COLORS` |
| [`COLOR_KEYS`](../frontend/src/theme.ts) | `lobby.colorRed` … `lobby.colorBlue` | the one colour→locale-key map, shared by the lobby cards, the picker, the results podium and `localizedPilotName` |
| [`BOT_POOL`](../frontend/src/theme.ts) | `Siri, Alexa, Cortana` | the three assistant names a bot seat can draw (the host is never a bot, so 3 is enough) |
| [`BASE_MODE_HUE`](../frontend/src/pages/LudoLobby/ludoLobbyTypes.ts) | `#b8a6e4` | the lobby's "base game" room chip: a room with no mutator is a category, not an empty cell |
| [`STATUS_STYLE`](../frontend/src/theme.ts) (theme) | online `#4bbf7b`, playing `#f0c24e`, offline `#6b6255` | presence dot colour, mirroring the backend's `PresenceStatus` |
| [`THEMES`](../frontend/src/styles/themes/index.ts) | `retro80` (`RETRO 80'S`, `#ff007f`/`#00f0ff`), `retro70` (`RETRO 70'S`, `#e5340b`/`#ffb000`) | the theme registry's ordered rows (`styles/themes/index.ts`). The switcher renders them, `storedTheme()` validates `retro_theme` against `THEME_BY_ID`, and each row also carries its piece set, hero scene, dice era, theme colour and switcher cue. The labels are not translated: a decade is spelled the same way in all three locales |
| [Clash plate colours](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | red `#e05050`, green `#5fd08a`, yellow `#f0d18a`, blue `#4a92e0` | the clash overlay's plates and bars, read as `var(--clash-<colour>, <fallback>)`. The vars are **not** defined in the theme tables, so the fallback is the effective value |

**Design tokens: `styles/themes/retro80/theme.css`** (🎨): `:root, [data-theme='retro80']` is the default block and
`styles/themes/retro70/theme.css` is the second theme. The attributes are set on both `<html>` and `<body>`;
the 70s table is placed **after** the default one because `:root` and `[data-theme='retro80']` are
both specificity 0-1-0, so only source order decides. The two tables must declare the same names in the
same order, because a name one table has and the other lacks paints as `unset` under that era.

| Token | Value | Role |
|---|---|---|
| [`--bg-primary`](../frontend/src/styles/themes/retro80/theme.css) | `#0d0221` | the shell's ground colour, painted under `--shell-image` on `html, body` and behind every card |
| [`--bg-secondary`](../frontend/src/styles/themes/retro80/theme.css) | `#190a38` | panels, scrollbar track |
| [`--bg-card`](../frontend/src/styles/themes/retro80/theme.css) | `rgba(25, 10, 56, 0.85)` | card fill |
| [`--accent-cyan`](../frontend/src/styles/themes/retro80/theme.css) | `#00f0ff` | primary accent (blue seat) |
| [`--accent-pink`](../frontend/src/styles/themes/retro80/theme.css) | `#ff007f` | secondary accent (red seat), default border |
| [`--accent-yellow`](../frontend/src/styles/themes/retro80/theme.css) | `#ffe600` | highlight (yellow seat), and the third state: a warning, a caution or an in-progress row |
| [`--accent-purple`](../frontend/src/styles/themes/retro80/theme.css) | `#9d00ff` | gradient partner |
| [`--text-main`](../frontend/src/styles/themes/retro80/theme.css) | `#ffffff` | body text |
| [`--text-muted`](../frontend/src/styles/themes/retro80/theme.css) | `#b8a6e4` | secondary text |
| [`--text-soft`](../frontend/src/styles/themes/retro80/theme.css) | `#d4caef` | captions and empty-state lines (lighter than muted) |
| [`--border-color`](../frontend/src/styles/themes/retro80/theme.css) | `#ff007f` | default border |
| [`--box-shadow`](../frontend/src/styles/themes/retro80/theme.css) | `0 0 15px rgba(255,0,127,.5), inset 0 0 15px rgb(var(--accent-cyan-rgb) / 0.2)` | panel glow |
| [`--font-heading`](../frontend/src/styles/themes/retro80/theme.css), `--font-display` | `'Atkinson Hyperlegible Next', system-ui, sans-serif` | UI face (Braille Institute, low-vision legibility) |
| [`--font-mono`](../frontend/src/styles/themes/retro80/theme.css) | `'Atkinson Hyperlegible Mono', ui-monospace, 'Courier New', monospace` | tabular readouts and room codes |
| [`--grid-line-color`](../frontend/src/styles/themes/retro80/theme.css) | `rgba(255, 0, 127, 0.35)` | perspective grid lines |
| [`--grid-bg-glow`](../frontend/src/styles/themes/retro80/theme.css) | `rgba(157, 0, 255, 0.2)` | grid horizon glow |
| [`--btn-bg`](../frontend/src/styles/themes/retro80/theme.css) | `linear-gradient(135deg, #ff007f, #9d00ff)` | button fill |
| [`--btn-hover-shadow`](../frontend/src/styles/themes/retro80/theme.css) | `0 0 20px var(--accent-cyan), 0 0 35px #ff007f` | button hover glow |
| [`--crt-scanline-opacity`](../frontend/src/styles/themes/retro80/theme.css) | `0.15` | CRT scanline overlay |
| [`--crt-flicker-opacity`](../frontend/src/styles/themes/retro80/theme.css) | `0.03` | CRT flicker overlay |
| [`--window-header-bg`](../frontend/src/styles/themes/retro80/theme.css) | `linear-gradient(90deg, #ff007f, var(--accent-cyan))` | OS-window title bar |
| [`--window-header-text`](../frontend/src/styles/themes/retro80/theme.css) | `#ffffff` | its text |
| [`--card-border-style`](../frontend/src/styles/themes/retro80/theme.css) | `2px solid var(--accent-pink)` | card border shorthand |
| [`--fs-border`](../frontend/src/styles/theme-base.css) / `--fs-bg` / `--fs-glow` | `var(--accent-pink)` / `var(--bg-card)` / `rgb(var(--accent-pink-rgb) / 0.5)` | the theme popover's border, fill and glow; derived from the theme in `theme-base.css`, not declared per era |
| [`--shell-image`](../frontend/src/styles/themes/retro80/theme.css) | `linear-gradient(to bottom, rgba(13,2,33,.30) 0%, rgba(13,2,33,.62) 100%)`, then `url('./80s-Synthwave-Cityscape.jpg')` | the `html, body` ground, and the only per-era layer a route may not cover: no page mounts a backdrop of its own; the plate lives in the theme's own folder and Vite hashes it into `/assets/`. Read as `background-image`, so the **dim is the first layer** (the first layer paints on top) and `to bottom` is **two words**: an underscore replaces the space and a plate drawn above the dim hides the scene |
| [`--accent-*-rgb`](../frontend/src/styles/themes/retro80/theme.css) | `255 0 127` / `0 240 255` / `255 230 0` / `157 0 255` | the four accents as `r g b`, read as `rgb(var(--accent-*-rgb) / a)` so a tint can carry an alpha and still follow the theme |
| [`--ink-rgb`](../frontend/src/styles/themes/retro80/theme.css) / `--shade-rgb` / `--bg-primary-rgb` | `255 255 255` / `0 0 0` / `13 2 33` | the neutrals as `r g b`: the ink every surface tints with, the shadow under it, the ground |
| [`--bg-void-rgb`](../frontend/src/styles/themes/retro80/theme.css) / `--bg-panel-rgb` | `5 2 18` / `10 2 28` | the navy ramp below the ground: a scrim or an empty well, and a panel's own fill (which is also the bottom of a raised gradient) |
| [`--bg-raise-rgb`](../frontend/src/styles/themes/retro80/theme.css) / `--bg-card-rgb` | `20 6 46` / `25 10 56` | the two above it: the top of a raised gradient (a navbar popover, the bell's dropdown), and a card, a podium, a room row |
| [`--start-overlay-bg`](../frontend/src/styles/themes/retro80/theme.css) | `rgba(13, 2, 33, 0.45)` | the press-start card's fill |
| [`--start-overlay-glow`](../frontend/src/styles/themes/retro80/theme.css) / `--start-overlay-inset` | `rgba(255,0,127,.35)` / `rgb(var(--accent-cyan-rgb) / 0.2)` | the two layers of that card's shadow |
| [`--state-on`](../frontend/src/styles/themes/retro80/theme.css) / `--state-on-rgb` | `#00ff88` / `0 255 136` | the state pair's **on**: met, ready, valid, online, sent. Only a condition reads it, never a seat, a mode or a rule |
| [`--state-on-ink`](../frontend/src/styles/themes/retro80/theme.css) | `#0b021a` | the text that sits ON a lit pill (an enabled badge, an accept button) |
| [`--state-off`](../frontend/src/styles/themes/retro80/theme.css) / `--state-off-rgb` | `#ff0055` / `255 0 85` | the pair's **off**: muted, refused, missed, out |

**The 1970s block (`[data-theme='retro70']`)** 🎨: the approved stills' palette
(`/tmp/theme-mockups`, `gen.py`'s `PAL['retro70']`), so the shell and the canvas painters cannot
disagree. One deliberate lift: `--accent-cyan` takes the palette's `a1t` (`#5FB3B0`) rather than its
`a1` (`#3F8A8C`), because the app paints small cyan text in 169 places and `a1` on `--bg-primary` only
reaches 4.6:1.

| Token | Value | Note |
|---|---|---|
| [`--bg-primary`](../frontend/src/styles/themes/retro70/theme.css) | `#14100e` | walnut |
| [`--bg-secondary`](../frontend/src/styles/themes/retro70/theme.css) | `#241a12` | panels, scrollbar track |
| [`--bg-card`](../frontend/src/styles/themes/retro70/theme.css) | `rgba(43, 30, 21, 0.85)` | card fill |
| [`--accent-cyan`](../frontend/src/styles/themes/retro70/theme.css) | `#5fb3b0` | primary accent (teal, lifted from `a1` for contrast) |
| [`--accent-pink`](../frontend/src/styles/themes/retro70/theme.css) | `#e5340b` | secondary accent (hot red), default border |
| [`--accent-yellow`](../frontend/src/styles/themes/retro70/theme.css) | `#ffb000` | highlight (amber), and the third state: 9.05:1 on the card, 29.0° of hue from the avocado |
| [`--accent-purple`](../frontend/src/styles/themes/retro70/theme.css) | `#0c5679` | gradient partner (deep blue) |
| [`--text-main`](../frontend/src/styles/themes/retro70/theme.css) | `#ffe7bd` | body text (cream) |
| [`--text-muted`](../frontend/src/styles/themes/retro70/theme.css) | `#c9b08a` | secondary text (sand) |
| [`--text-soft`](../frontend/src/styles/themes/retro70/theme.css) | `#e3d2ae` | captions and empty-state lines |
| [`--border-color`](../frontend/src/styles/themes/retro70/theme.css) | `#e5340b` | default border |
| [`--box-shadow`](../frontend/src/styles/themes/retro70/theme.css) | `0 0 15px rgba(229,52,11,.45), inset 0 0 15px rgba(255,176,0,.2)` | panel glow |
| [`--font-heading`](../frontend/src/styles/themes/retro70/theme.css), `--font-display` | `'Comfortaa', 'Atkinson Hyperlegible Next', system-ui, sans-serif` | the era's face, vendored; the UI face stays Atkinson |
| [`--font-mono`](../frontend/src/styles/themes/retro70/theme.css) | `'Atkinson Hyperlegible Mono', …` | unchanged: readouts keep tabular figures |
| [`--grid-line-color`](../frontend/src/styles/themes/retro70/theme.css) / `--grid-bg-glow` | `rgba(255,176,0,.28)` / `rgba(242,138,15,.18)` | grid and horizon glow |
| [`--btn-bg`](../frontend/src/styles/themes/retro70/theme.css) | `linear-gradient(135deg, #e5340b, #f28a0f)` | button fill |
| [`--btn-hover-shadow`](../frontend/src/styles/themes/retro70/theme.css) | `0 0 20px #ffb000, 0 0 35px #e5340b` | button hover glow |
| [`--crt-scanline-opacity`](../frontend/src/styles/themes/retro70/theme.css) / `--crt-flicker-opacity` | `0.1` / `0.02` | CRT overlays |
| [`--window-header-bg`](../frontend/src/styles/themes/retro70/theme.css) / `--window-header-text` | `linear-gradient(90deg, #e5340b, #ffb000)` / `#ffe7bd` | OS-window title bar |
| [`--card-border-style`](../frontend/src/styles/themes/retro70/theme.css) | `2px solid var(--accent-pink)` | card border shorthand |
| [`--shell-image`](../frontend/src/styles/themes/retro70/theme.css) | `linear-gradient(to bottom, rgba(20,16,14,.50) 0%, rgba(20,16,14,.80) 100%)`, then `url('./1970s-Orbital-Colony.jpg')` | the orbital colony is the 70s shell's ground, painted the way the 80s shell wears its cityscape, and never covered by a route; the plate sits in the theme's own folder. The dim is the heavier pair on purpose: this art is a daylight scene, so the 80s values would leave it twice as bright behind the same panel |
| [`--accent-*-rgb`](../frontend/src/styles/themes/retro70/theme.css) | `229 52 11` / `95 179 176` / `255 176 0` / `12 86 121` | the same channel forms in the 70s palette, so a tint follows the era |
| [`--ink-rgb`](../frontend/src/styles/themes/retro70/theme.css) / `--shade-rgb` / `--bg-primary-rgb` | `255 231 189` / `26 16 9` / `20 16 14` | warm ink and warm black: a cold white or a cold black reads purple and blue-grey over walnut |
| [`--bg-void-rgb`](../frontend/src/styles/themes/retro70/theme.css) / `--bg-panel-rgb` | `12 9 8` / `17 14 12` | the same two stops re-pitched onto the walnut ramp: a navy scrim reads purple over walnut, so each stop keeps its lightness step rather than its hue |
| [`--bg-raise-rgb`](../frontend/src/styles/themes/retro70/theme.css) / `--bg-card-rgb` | `30 24 21` / `43 30 21` | the card is the approved stills' value and the secondary's own ground; the raise is one step above it, so a popover still lifts off its panel by the same amount in both eras |
| [`--start-overlay-bg`](../frontend/src/styles/themes/retro70/theme.css) | `rgba(11, 8, 5, 0.55)` | black at 55%: the navy card reads purple over walnut |
| [`--start-overlay-glow`](../frontend/src/styles/themes/retro70/theme.css) / `--start-overlay-inset` | `rgba(255,176,0,.35)` / `rgba(229,52,11,.22)` | the card's shadow, in the palette's amber and red |
| [`--state-on`](../frontend/src/styles/themes/retro70/theme.css) / `--state-on-rgb` | `#82903f` / `130 144 63` | avocado, 4.75:1 on `--bg-card` and 5.41:1 on `--bg-primary` |
| [`--state-on-ink`](../frontend/src/styles/themes/retro70/theme.css) | `#1a1009` | warm black (the same value as `--shade-rgb`), 5.36:1 on the lit pill |
| [`--state-off`](../frontend/src/styles/themes/retro70/theme.css) / `--state-off-rgb` | `#e8697d` / `232 105 125` | cranberry rose, 5.33:1 on the card: 20.7° of hue from the border's vermilion and 50.9° from the amber warning, so a refusal reads as neither chrome nor caution |

**State tokens.** `--state-on` and `--state-off` report condition. On, met, valid, ready, online and sent use `--state-on`; off, muted, refused, missed and out use `--state-off`. The 80s values are the default palette; the 70s values are the measured pair above.

**Accent tokens.** `--accent-cyan`, `--accent-pink`, `--accent-purple` and `--accent-yellow` each declare a colour and, where needed, an `-rgb` channel. Yellow is the caution and in-progress colour; it is not a third state token. Seat hues (`COL` and the two `SEAT_HUES`), mode chrome, hero art, the board grid line and the theme swatch stay literal because they identify a seat, a mode or a theme.

**The piece palettes: `game/piecePaint.ts` plus each theme's `pieces/palette.ts`** (🎨): every part is painted from
*roles*, and `paletteLadder(color, lo)` resolves them from that seat's own value ladder, so one drawing serves all four
hues and parts are separated by lightness, never by hue. The 70s set's `piecePalette` passes `.52`; the 80s set's
`piecePalette80` passes `.30`, because black leather and a long black coat at `.52` on the synthwave cell are a
silhouette. `--` means "not a colour role".

| Constant | Value | Role |
|---|---|---|
| [`hi`](../frontend/src/game/piecePaint.ts) / `lit` | seat hue mixed 62% / 34% towards `#ffffff` | the lifted values, and the globe's gradient start |
| [`shd`](../frontend/src/game/piecePaint.ts) / `lo` / `deep` | seat hue mixed 22% / 52% / 74% towards `#000000` | the sunken values: straps, arms, boots. The 80s set takes `lo` at **30%** (`paletteLadder(color, 0.3)`), so every garment volume and both gradients' dark stop lift together |
| [`deepink`](../frontend/src/game/piecePaint.ts) | seat hue mixed 86% towards `#0a0716` | a hue-tinted near-black, so an outline still belongs to its piece |
| [`pop`](../frontend/src/game/piecePaint.ts) | blue `#ffb000`, red `#f6e7c6`, green `#5fb3b0`, yellow `#7b4dff` | the one accent, per hue: cream works for three seats and is invisible on yellow, so yellow takes the violet complement |
| [`ink`](../frontend/src/game/piecePaint.ts) / `cream` / `gold` / `white` | `#0a0716` / `#ffe7bd` / `#d4a017` / `#ffffff` | the fixed values: every outline, the cream highlights and 80s face paint, the 1970s red squad's anodised gold faceplate, and the specular literals |
| [`skin`](../frontend/src/game/piecePaint.ts) | `#c98a63` | the 80s set's one face tone, off the ladder beside `cream`/`white`: one tone, no shading wash, at 7.03:1 on the cell |
| [`PIECE_GRADIENT.lid`](../frontend/src/game/piecePaint.ts) | `hi → base (0.46) → lo` | the torso |
| [`PIECE_GRADIENT.lidCrew`](../frontend/src/game/piecePaint.ts) | `lit → base (0.55) → lo` | the hero's torso, lit flatter for a figure 47 px tall |
| [`PIECE_GRADIENT.gid`](../frontend/src/game/piecePaint.ts) | `hi → base (0.5) → lo`, radial at `0.33/0.28` r `0.9` | the helmet globe |
| [`CREW_TURN`](../frontend/src/game/pieceGeometry.ts) | squash `0.8` (cos 37°), slide `6` | a turned head's squash and slide: the whole of `poseTurn`'s one matrix: both numbers, both sets, no per-set table left |
| [`PIECE_FACE_80`](../frontend/src/styles/themes/retro80/pieces/pieceParts80.ts) | red `[4,12)`, blue `[2,5)`, green `[4,6)`, yellow `[1,4)` | the slice of each 80s head a pose may move: the face plate `cutAtNeck` turns. `parts80.py`'s `FACE80`, asserted against each head on import and emitted into `styles/themes/retro80/pieces/pieceParts80.ts`; everything outside it (crest, pods, jaw, chin bar) is outline and does not move |
| [`PIECE_HEAD_80`](../frontend/src/styles/themes/retro80/pieces/pieceParts80.ts) | red `12`, green `11`, yellow `6`, blue `13` | how many parts of each 80s figure sit above the neck: `parts80.py`'s `HEAD_END` seam, emitted into `styles/themes/retro80/pieces/pieceParts80.ts` so `cutAtNeck` can find the head a pose turns |


### 13. Client timing

**Owner:** `frontend/src/game/timing.ts` 🖥️: "the delays the client owns and no other build counts".
The thirty-two both builds count (the three clash windows, the result scene's acts, the four card
lengths and the receipt's margin, the text-only card, the opt-in capture card's four, the goal
celebration's four, the step animation and the die's six acts with the 3700 ceiling they add up to)
are in `common/src/timing.constants.ts` 📦; the SPA reads
`../__shared__/timing.constants` and the engine reads its own copy, so there is no second declaration
to keep in step. The clash windows stay **presentation only**: the server sends absolute deadlines and
the overlay follows those, so they decide the card animation, never the game state.

**The result card's clock: three acts' worth of numbers, one card.** The 1700 ms scene is cut into
its two acts, so an act can be re-timed without moving the other, and the card is their
sum plus a per-path read window rather than one guessed total. The split changes no visible beat: the attack's last beat still falls at 703 and the cell still lands at 1121. A **wall** adds
nothing to the scene's acts but time to one of them: its attack act carries a 900 ms beat (`the dome
taking the hit, then holding`), so every card drawn on a wall is 3600 instead of 2700. A **breach** (the attacker's win against the last defender of a wall) is the one card with a third act, so it is
the longest card there is: a wall's attack + cloud + jail and no read window, 4000, because its
sentence lives inside the cloud act instead of after the scene.

| Constant | Value | What it times |
|---|---|---|
| [`SCENE_ATTACK_MS`](../common/src/timing.constants.ts) | 700 | the beam, the strike, the wall's flare and the subtraction: every beat of `ResultFx`'s attack act is budgeted in this, and the marks pinned to its head keep it on a wall too |
| [`SCENE_WALL_BEAT_MS`](../common/src/timing.constants.ts) | 900 | the wall's own beat, added to its attack act: the dome takes the hit at 260, blobs over to a peak at 700, resolves at 880, loses its face ring by 1000, then holds for the last 600 |
| [`SCENE_WALL_ATTACK_MS`](../common/src/timing.constants.ts) | 1600 | a wall's attack act: `SCENE_ATTACK_MS + SCENE_WALL_BEAT_MS`, which is what every "after the attack act" start reads (a wall's jail opens at 1600, a breach's cloud too) |
| [`SCENE_JAIL_MS`](../common/src/timing.constants.ts) | 1000 | the cell: the bars travel from 136, land at 421 and hold for 579 ms of stillness |
| [`SCENE_CLOUD_MS`](../common/src/timing.constants.ts) | 1400 | the breach's cloud: it is up at 500 and holds, and the sentence joins it at 400 and finishes with the act |
| [`RESULT_FX_MS`](../common/src/timing.constants.ts) | 1700 | the scene every card has on the pair stage: `SCENE_ATTACK_MS + SCENE_JAIL_MS`, so a re-timed act moves both builds at once |
| [`RESULT_HEADLINE_READ_MS`](../common/src/timing.constants.ts) | 1000 | the headline's read window after the last act |
| [`CLASH_RESULT_MS`](../common/src/timing.constants.ts) | 2700 | a pair's card: the scene + the read window |
| [`CLASH_WALL_RESULT_MS`](../common/src/timing.constants.ts) | 3600 | a wall's card: the same scene and read window plus the beat. A wall round mid-chain and a wall repulse alike, because the stage that plays the beat is chosen by the stack and not by who won |
| [`CLASH_BREACH_RESULT_MS`](../common/src/timing.constants.ts) | 4000 | the breach card: a wall's attack + cloud + jail, no read window. A final card by definition, and the longest there is: the freeze is derived from it |
| [`CLASH_TEXT_ONLY_MS`](../common/src/timing.constants.ts) | 1400 | the card with the room's acts switched off: no scene, no scene sound, only the text |

Three readers pick between them, through one function (`clashCardMs` in `frontend/src/game/timing.ts`):
the overlay's own timer, the receipt `Game.tsx` sends the engine, and the engine's own deadline for a
card nobody sits on (which mirrors the function in `clash-engine.ts` from the same constants). The
receipt is the card's length plus `CARD_HOLD_MARGIN_MS`: 2900 on a pair's card, 3800 on a wall's,
4200 on a breach and 1600 on a text-only one.

**The opt-in capture card's clock**: shared, because three readers count it: the panel's fade, the
client's roll guard, and the engine's bot pacing (`socket/server.ts`). It is *added* from its parts,
never a guessed total, and the gesture it wraps is `RESULT_FX_MS` verbatim, so the card can never be
shorter than the clip it plays.

| Constant | Value | What it times |
|---|---|---|
| [`CAPTURE_CARD_HOLD_MS`](../common/src/timing.constants.ts) | 210 | the cell, held still AFTER the gesture stops (the gesture's own tail is 579 ms of a still cell) |
| [`CAPTURE_CARD_FADE_MS`](../common/src/timing.constants.ts) | 300 | the panel's own fade out |
| [`CAPTURE_CARD_MS`](../common/src/timing.constants.ts) | 2210 | the whole card: `RESULT_FX_MS` 1700 + the hold + the fade |
| [`CAPTURE_CARD_GRACE_MS`](../common/src/timing.constants.ts) | 150 | the roll guard's slack past the card (a press inside it is dropped; the engine paces bots by it too) |

**The goal's beat**: shared for the same reason the capture card's is: two readers count it, the
client's celebration and the engine's bot pace (`socket/server.ts`). A piece reaching home gets exactly
**one** overlay, and the room's effects rule picks which: with the rule off, confetti over the board for
`GOAL_FX_MS`; with it on, the ramp card for `GOAL_CARD_MS` and then its fade. The starburst on the walk's
last tick and the fanfare are **not** the rule's business and play on every goal, and the result modal
waits the celebration out and then `RESULTS_MODAL_DELAY_MS`: the sum, never the larger of the two.

| Constant | Value | What it times |
|---|---|---|
| [`GOAL_FX_MS`](../common/src/timing.constants.ts) | 900 | the confetti's whole life, and the beat a bot waits out with the acts off |
| [`GOAL_CARD_MS`](../common/src/timing.constants.ts) | 1100 | the ramp card's hold: the figure climbs for 539 of it, lands by 803, and the station's flash is gone by 914 |
| [`GOAL_CARD_FADE_MS`](../common/src/timing.constants.ts) | 300 | the panel's own fade, after the hold: the lever if the celebration reads long |
| [`GOAL_CARD_TOTAL_MS`](../common/src/timing.constants.ts) | 1400 | the card all told (`GOAL_CARD_MS + GOAL_CARD_FADE_MS`), and the beat a bot waits out with the acts on |
| [`GOAL_BURST_MS`](../frontend/src/game/timing.ts) | 700 | client only: the starburst's own length, read by its keyframes, and inside every celebration |

**Key-shift presentation**: client-only, because the engine sends the absolute switch instants and the
overlay schedules its own timers against them. Nothing here decides the game; the server judges a press
against the live letter on its own clock. The warning is a cue in its own right: the banner carries
`clash-switch-warn` / `clash-switch-warn--on` (one `pulse-glow` breath of 400 ms, inside the stylesheet's
`prefers-reduced-motion` gate rather than a hook) and the sting sounds with it, `playCyberReject()` 400 ms
ahead of the flip rather than on it, so the flip keeps its own three cues.

| Constant | Value | What it shows |
|---|---|---|
| [`CLASH_SWITCH_WARN_MS`](../frontend/src/game/timing.ts) | 400 | how far ahead the "LETTER SWITCHING!" banner fires (it never names the new letter) |
| [`CLASH_SWITCH_WARN_HOLD_MS`](../frontend/src/game/timing.ts) | 300 | how long the banner lingers after the switch |
| [`CLASH_SWITCH_FLIP_MS`](../frontend/src/game/timing.ts) | 110 | one half of the 220 ms badge flip: the face is edge-on exactly AT the switch, so the new letter is never late |
| [`CLASH_SWITCH_PAD_STAGGER_MS`](../frontend/src/game/timing.ts) | 40 | per-circle landing delay when the touch pad changes to the next server-dealt pad (0/40/80/120 ms) |

**Client-only**

| Constant | Value | What it shows |
|---|---|---|
| [`CLASH_FIGHT_FLASH_MS`](../frontend/src/game/timing.ts) | 700 | "FIGHT!" flash at press start |
| [`CLASH_UI_TICK_MS`](../frontend/src/game/timing.ts) | 250 | overlay re-render cadence (bars, timer) |
| [`TOUCH_FLASH_MS`](../frontend/src/game/timing.ts) | 120 | touch pad pressed state |
| [`DICE_BRAKE_ARM_MS`](../frontend/src/game/timing.ts) | 320 | a tap younger than this is a double tap, not a catch: `DICE_ACCEL_MS` itself, so the throw owns the die |
| [`RESULTS_MODAL_DELAY_MS`](../frontend/src/game/timing.ts) | 900 | beat after the last move before the results modal |
| [`PENDING_MOVE_GUARD_MS`](../frontend/src/game/timing.ts) | 3000 | safety net for a move that never answers |
| [`CAPTURE_FX_MS`](../frontend/src/game/timing.ts) | 600 | the capture burst's own length; interpolated into both copies' inline `animation` so the keyframes hold no 600 |
| [`CAPTURE_FX_CARD_OPACITY`](../frontend/src/game/timing.ts) | 0.7 | the burst as it reads over the clash result card |
| [`CAPTURE_FX_AFTER_CARD_MS`](../frontend/src/game/timing.ts) | 50 | beat between the card leaving and the board's real burst |

**The die's plan: `RollPlan`** is shared, and it is the one place a roll's presentation is decided. `dice_rolled` carries it beside `value`; the face remains the engine's. A plan spells out `id`, `version`, `kind`, `totalMs`, `accelMs`, `spinMs`, `slowdownMs`, `acuteMs`, `acuteSlowdownMs`, `spinTurns` and `flops: { count, max, dir, lengths }`. The flop budget is carved out of the spin, so a draw changes the spin, never the landing instant.

- **Human:** `3100 = 320 + spin + 560 + 200 × flops`; spin is 2220, 2020 or 1820 ms for 0, 1 or 2 flops; `spinTurns` is 4; `flops.max` is 2. Every human roll uses this, including PvP and hotseat.
- **PvE bot:** `2000 = 320 + spin + 560 + 200 × flops`; spin is 1120 or 920 ms for 0 or 1 flop; `spinTurns` is 2; `flops.max` is 1. Gated to an `isBot` seat, not a new global ceiling.
- **Two flops** use the weighted `267 + 133`; one uses `200`; zero has `lengths: []`, no edge pose, and settles on the face at the end of SLOWDOWN.
- **Fallback:** `fallbackRollPlan()` is the 3100 ms human shape with zero flops. A plan arriving after `DICE_ACCEL_MS` (320 ms) changes neither the committed spin nor the tail, so the landing instant is exact. `isRollPlan` rejects an absent, malformed or unknown-version object as a whole.

**The die's landing: `diceLandAt(start, plan, valueAt, brakeAt, tappedFlops)`** is the whole schedule, and the acts it adds up are the plan's own. The two shapes are:

- no catch → `max(valueAt, start + plan.totalMs)`
- a catch → `max(valueAt, brakeAt + acuteMs + acuteSlowdownMs + 200 × tappedFlops)`

The fit rule (`diceAcceptedTap`) accepts the `+1` only while its full acute tail fits before `plan.totalMs`; otherwise it accepts the base count if that fits; otherwise the tap is ignored. The window closes when SPIN ends (`diceTapClosesAt`, `start + accelMs + spinMs`). A late base-0 tap therefore drops the `+1` and plays acute with no flop. The roller and every watcher use the same accepted absolute flop count; `dice_tapped` carries `rollId`, `elapsedMs` and that count. A tap arriving after a watcher's tail has started is ignored. `piece_moved` then waits out what is **left** of `rollLandAtRef`, not the whole total. `DICE_BRAKE_ARM_MS` is `DICE_ACCEL_MS` itself, never a second number.

**The die's three cues** are the client's alone, voiced from one exported table (`DICE_SFX` in
`utils/audio/audio.ts`) and scheduled by `Die` at instants the acts already have: no cue adds time:

| Cue | How often | Its spacing |
|---|---|---|
| [`playDiceSpinTick(era)`](../frontend/src/utils/audio/audio.ts) | once per quarter turn of SPIN | `spinMs / (4 × spinTurns)`: 138.75 ms at a 4-turn 2220 ms human spin, 115/140 ms on the 2-turn bot plan; a catch's acute act ticks `acuteTurns × spinTurns` times at `acuteMs / that` = 95 ms on a human plan |
| [`playDiceFlop(index, era)`](../frontend/src/utils/audio/audio.ts) | once per landing of the tail, all but the last | the plan's own `flops.lengths` (267/133 on a two-flop tail, 200 on one; none on zero) |
| [`playDiceSettle(value, era)`](../frontend/src/utils/audio/audio.ts) | once, on the last landing | the landing itself: the same instant `diceLandAt` returns |

The era is an argument from the call site (the `playUiBeep(520, 0.06)` pattern), not state on the
engine, so the store's theme stays the only copy; every one of the three is gated on `muted`, scaled
by `volume` and wrapped in `try/catch`, like every other cue in the file.


### 14. Client cadences

**Owners:** `frontend/src/store/store.tsx` 🖥️, `frontend/src/api.ts` 🖥️, `frontend/src/authRefreshLock.ts` 🖥️,
`components/NotificationToast/` 🖥️, `hooks/useNotifications.tsx` 🖥️, `pages/Game/Game.tsx` 🖥️,
`pages/Profile/Profile.tsx` 🖥️, and `backend/src/realtime/realtime-broadcaster.service.ts` 🗄️ for the two
`ROOMS_*` values. No screen polls: the lobby, the friend lists, presence and the bell are pushed over
the session socket, so the only client timers left are the client rows below.

| Constant / literal | Value | What it paces |
|---|---|---|
| [`ACCESS_TOKEN_REFRESH_MS`](../frontend/src/store/storage.ts) | 840000 (14 min) | proactive refresh, one minute before the 15-minute access token expires |
| [`ROOMS_DEBOUNCE_MS`](../backend/src/realtime/realtime-broadcaster.service.ts) | 500 (backend) | how long a burst of `rooms:changed` publishes is folded into one snapshot read before the diff is emitted |
| [`ROOMS_REPAIR_TICK_MS`](../backend/src/realtime/realtime-broadcaster.service.ts) | 30000 (backend) | recompute-and-emit-on-change, and count the diffs it emits (a steady non-zero count is a missed publish) |
| [Room code](../frontend/src/pages/Game/Game.tsx) and `[COPY]` badge (inline) | 1500 | how long the confirmation holds: `[COPIED OK]` beside a copied room code (`Game.tsx`) and beside the copied handle in the profile header (`Profile.tsx`) |
| [`TOAST_AUTOCLOSE_MS`](../frontend/src/components/NotificationToast/notificationToastInfo.ts) | 8000 | one clock for every notification card (the live arrival and the boot digest alike), switchable off by the `notifAutoClose` preference; the entrance (30) and the exit (350) are transitions, not windows |
| [`LOCK_TTL_MS`](../frontend/src/authRefreshLock.ts) | 10000 | the cross-tab refresh lock in `lr.authRefreshLock`; a dead holder cannot wedge the other tabs |
| [`RESULT_WAIT_MS`](../frontend/src/authRefreshLock.ts) | 3000 | how long a losing tab waits for the winning tab's refresh result over the `BroadcastChannel` |
| [`RESULT_POLL_MS`](../frontend/src/authRefreshLock.ts) | 100 | how often it re-checks for that result |
| [`PROBE_ATTEMPTS`](../frontend/src/api.ts) | 3 | `/me` probes after a lost refresh race before treating the session as ended |
| [`PROBE_GAP_MS`](../frontend/src/api.ts) | 250 | gap between those probes |
| [`CHANNEL_NAME`](../frontend/src/authRefreshLock.ts) | `lr.authRefresh` | the BroadcastChannel name the tabs share |
| [`ACTIVE_MATCH_KEY`](../frontend/src/store/storage.ts) / `SEATS_KEY` | `lr.activeMatch`, `lr.seats` | §17 |


### 15. Layout, size and z-index

**Owners:** `frontend/src/components/Board/Board.tsx` 🖥️ and `frontend/src/game/boardGeometry.ts` 🖥️ (board),
`components/CaptureBurst.tsx` 🖥️, `components/GoalBurst.tsx` / `GoalConfetti.tsx` / `GoalCard.tsx` 🖥️,
`game/ClashOverlay/ClashOverlay.tsx` 🖥️, `pages/Game/Game.tsx` 🖥️,
`components/RetroNavbar/` 🖥️, `hooks/useFitTextSize.ts` 🖥️, `components/NotificationToast/` 🖥️.

**Board geometry**: one mapping shared by the renderer and anything that has to point at a square
(the capture burst's anchor is measured from the cell's `data-cell` rect).

| Constant | Value | What it decides |
|---|---|---|
| [`TRACK_CELLS`](../frontend/src/game/boardGeometry.ts) | 52 cells | the shared outer loop, track position 1–52 → `{r, c}` |
| [`RED_SEGMENT`](../frontend/src/game/boardGeometry.ts) | 13 cells | the red quarter is authored once and rotated 90° three more times (`rotate90`: `{r: c, c: 14 - r}` on the 15×15 grid) |
| [`HOME_LANES`](../frontend/src/game/boardGeometry.ts) | 5 cells × 4 colours | red lane authored once, the rest rotated by their quarter |
| [`TRACK_OFFSET`](../frontend/src/game/boardGeometry.ts) | red 0, green 13, yellow 26, blue 39 | same arithmetic as the engine 🔗 (§3) |
| [Board cells](../frontend/src/game/boardGeometry.ts) | 15 × 15 | the cross; `stepToCell` returns `null` for base and goal, which have no square |
| [`--board-cell`](../frontend/src/styles/themes/retro80/theme.css) / `--board-line` | 80s `#050515` / `#00f0ff`; 70s `#1b120b` / `#ffb000` | empty cell fill and track stroke, from each theme table |
| [`--board-yard`](../frontend/src/styles/themes/retro80/theme.css) / `--board-yard-border` | 80s `rgba(10, 2, 28, 0.95)` / `#2121ff`; 70s `rgba(43, 30, 21, 0.95)` / `#e5340b` | the four bases and the central yard |
| [`--board-frame`](../frontend/src/styles/themes/retro80/theme.css) / `--board-frame-shadow` | 80s `rgba(15, 6, 38, 0.95)` / neon frame shadow; 70s `rgba(36, 26, 18, 0.95)` / amber-and-red shadow | the 15 × 15 frame behind the cells |
| [`SAFE_STAR_CELLS`](../frontend/src/components/Board/Board.tsx) | derived from `1, 9, 14, 22, 27, 35, 40, 48` | the eight stars 🔗 (engine `SAFE_TRACK_POSITIONS`, §3) |
| [`SAFE_STAR_COLOR`](../frontend/src/components/Board/Board.tsx) / `SAFE_STAR_OUTLINE` | `#ffffff` / `#000000` | the two-layer star: white core plus black ring, so it clears all five cell fills |
| [`SAFE_STAR_POINTS`](../frontend/src/components/Board/Board.tsx) | 10-point star, 21.16 × 20.13 inside a 24 box | the star's SVG path (2.2 stroke fits) |

**Capture burst**

| Constant | Value | What it decides |
|---|---|---|
| [`SPARKS`](../frontend/src/components/CaptureBurst.tsx) | 8 entries | four on the axes (offset 20, size 7/6) and four on the diagonals (offset 14, size 5), seat colour alternating with white |
| [Ring](../frontend/src/components/CaptureBurst.tsx) | 34 × 34, inset −17, 3 px border, 12 px glow | the expanding ring around the anchor |
| [`KEYFRAMES_ID`](../frontend/src/components/CaptureBurst.tsx) | `capture-fx-keyframes` | the two `@keyframes` (`captureRing`, `captureSpark`) are injected once however many bursts are mounted |
| [`settleMs`](../frontend/src/pages/Game/Game.tsx) (inline, `Game.tsx`) | 600 captured / 350 plain | how long the landing holds before the turn is handed back; 600 keeps the burst mounted for its whole `CAPTURE_FX_MS` |

**Goal burst, confetti and ramp card**: the arrival's three layers, all mounted from `Game.tsx`'s one
`goalFx` state (32.5).

| Constant | Value | What it decides |
|---|---|---|
| [`RAYS`](../frontend/src/components/GoalBurst.tsx) (`GoalBurst.tsx`) | 12 entries, 30° pitch | long (40) and short (22/32) alternating so the silhouette is a star, not a wheel; the seat colour alternates with white |
| [Core / shock ring](../frontend/src/components/GoalBurst.tsx) | 26 × 26 inset −13 / 44 × 44 inset −22 | the flash on the square, and the one ring wider than the rays are long |
| [`PIECES`](../frontend/src/components/GoalConfetti.tsx) (`GoalConfetti.tsx`) | 20 entries, hand-laid | `dx` −66…68, `dy` 44…142 (all clearing +40, so nothing lands back on the square), spins −410…400, delays 0…130 ms inside `GOAL_FX_MS` |
| [`KEYFRAMES_ID`](../frontend/src/components/GoalBurst.tsx) | `goal-burst-keyframes`, `goal-confetti-keyframes`, `goal-card-keyframes` | each component's `@keyframes` injected once however many copies are mounted |
| [`GOAL_CARD_MAX_PX`](../frontend/src/components/GoalCard.tsx) / `GOAL_CARD_VIEWBOX` / `GOAL_CARD_ASPECT` | 336 / `0 0 200 130` / 200⁄130 | the ramp card's frame: the flash card's width cap at the card's own ratio |
| [Ramp (`GoalCard.tsx`)](../frontend/src/components/GoalCard.tsx) | `10,118 58,118 160,44 112,44` | the home stretch as a parallelogram band, 48 units wide, rising 74 over 102 |
| [Stations](../frontend/src/components/GoalCard.tsx) | 4, at 0.16/0.40/0.64/0.88 of the band, `r` 8.5 | one per piece a seat can bring home, filled bottom to top; the piece climbs to the one this move filled |
| [`PIECE_SCALE`](../frontend/src/components/GoalCard.tsx) | 0.42 | 42 units of `PieceFigure` against the 48-unit band; the feet are placed at the station, not the box |
| [Card z / burst z / confetti z](../frontend/src/pages/Game/Game.tsx) | 30 / 40 / 35 | the card is the flash card's 30; the burst sits above it, because the piece has left the square |

**Clash overlay**

| Constant | Value | What it decides |
|---|---|---|
| [`CLASH_BAR_WIDTH_PX`](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | 168 | the press bar: 4 px per press × `CLASH_TARGET` 42 |
| [`TOUCH_BUTTON`](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | `3cm` | touch pad circle diameter (a CSS length, so it scales with the device) |
| [`TOUCH_GAP`](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | `1cm` | inert space between circles |
| [`TOUCH_EDGE_BUFFER`](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | `1cm` | added to the safe-area inset |
| [`CLASH_TAP_COUNT`](../common/src/clash.constants.ts) | 1.5 | presses one tap sends; the shared constant is also the engine's clamp 🔗 |
| [`KEY_BADGE_W`](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) / `KEY_BADGE_H` | 67 / 61 | the static key box: 54 px glyph plus 2 mm clearance to the 2 px border |
| [Overlay backdrop](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | `rgba(0,0,0,.72)` + `blur(4px)` | what dims the board behind the card |

**Game page**

| Constant | Value | What it decides |
|---|---|---|
| [`WALL_BREAKER_PANEL_W`](../frontend/src/pages/Game/Game.tsx) / `WALL_BREAKER_PANEL_GAP` | 96 / 10 | the Wall Breaker token panel's width and the gap in front of it |
| [`CARD_ROOM_OVERHANG`](../frontend/src/pages/Game/Game.tsx) | 46 | extra room for display names in every room; the roster's overhang is 46, or 46 + 96 + 10 = 152 in clash mode, so the cards are equally wide either way |
| [`WALL_BREAKER_GLYPH`](../frontend/src/pages/Game/Game.tsx) | `🧨` | the token's glyph |
| [`MIN_FIT_BOARD_PX`](../frontend/src/pages/Game/Game.tsx) | 480 | the fitted board's floor; the fitted rows give up spacing first, and below the floor the existing whole-layout zoom keeps the room on one viewport |
| [Board size](../frontend/src/pages/Game/Game.tsx) | fitted `max(480px, min(650px, calc(100dvh - header - controls - actions - 38px)))`; stacked `min(650px, 66vh)` | the fitted `boardCap` is also the board's width after `rosterOverhang`; header, controls and action stack are the measured row heights (`--game-header-h`, `--game-controls-h`, `--game-actions-h`), and 38 px is `8 + 8` wrapper padding, the 6 px header margin, two 6 px row margins and a 4 px subpixel guard |
| [Fitted rhythm](../frontend/src/pages/Game/Game.tsx) | 8 px shell padding, 6 px header/row margins, 4 px action gap, 8 px button padding | every fitted room uses this compact rhythm; the 10 px rhythm and full-height buttons remain in the stacked layout, so there is no height breakpoint that makes the board shrink as the viewport grows |
| [Layout breakpoint](../frontend/src/pages/Game/Game.tsx) | desktop `1280px`; landscape tablet `1024–1279px` | the desktop and landscape-tablet layouts are both fitted three-column rooms; below 1024, or in portrait, the game stacks to one column and keeps ordinary page scroll |
| [Tactical grid](../frontend/src/pages/Game/Game.tsx) | desktop 285 px, then 310 px; landscape tablet `clamp(210px, 19.5vw, 250px)` | side columns at the `xl` and `2xl` breakpoints; the tablet variant narrows the two side tracks so the board keeps its square |
| [Game grid gap](../frontend/src/pages/Game/Game.tsx) | `clamp(28px, 2vw, 40px)`; landscape tablet `clamp(16px, 1.5vw, 20px)` | the `xl` and tablet grid gaps, also read by the board's centring margin |
| [Page width](../frontend/src/pages/Game/Game.tsx) | 1440 px | the game shell's maximum |

**Chat card: `components/ChatCard/chatCardMetrics.ts`** (one card for the room and the dock; the
height is a viewport function, not a fixed height)

| Constant | Value | What it decides |
|---|---|---|
| [`chatCardHeight(viewportHeight)`](../frontend/src/components/ChatCard/chatCardMetrics.ts) | `round(clamp(viewportHeight × 0.6, 420, 720))` | the overlay card's height: 420 at the minimum, 720 at the maximum, 60% of the window between; each host then clamps it to its own floor minus `CHAT_CARD_MARGIN` |
| [`CHAT_CARD_WIDTH`](../frontend/src/components/ChatCard/chatCardMetrics.ts) | 480 | the card's width; both hosts shrink it to `min(480, innerWidth - 32)` |
| [`CHAT_CARD_MIN_HEIGHT`](../frontend/src/components/ChatCard/chatCardMetrics.ts) / `CHAT_CARD_VH` / `CHAT_CARD_MAX_HEIGHT` | 420 / 0.6 / 720 | the three inputs to `chatCardHeight()` |
| [`CHAT_CARD_MARGIN`](../frontend/src/components/ChatCard/chatCardMetrics.ts) | 16 | the viewport margin on every edge, and the 32 px subtracted from the width |
| [`COMPOSER_MAX_HEIGHT`](../frontend/src/components/ChatCard/chatCardMetrics.ts) | 140 | the composer's growth ceiling before it scrolls |
| [`PREVIEW_LINES`](../frontend/src/components/ChatCard/chatCardMetrics.ts) | 3 | lines the compact slot previews |
| [`PANEL_WIDTH`](../frontend/src/components/ChatCard/chatCardMetrics.ts) / `PANEL_GAP` | 240 / 8 | the INVITE COMMS panel's width and the gap beside the card |

**Navbar label fit: `RetroNavbar.tsx`** (each label is measured, never guessed)

| Constant | Value | What it decides |
|---|---|---|
| [`NAV_LABEL_BASE_PX`](../frontend/src/components/RetroNavbar/RetroNavbar.tsx) | 13.6 | starting size (≈0.85 rem) before the first measurement |
| [`NAV_LABEL_MIN_PX`](../frontend/src/components/RetroNavbar/RetroNavbar.tsx) / `NAV_LABEL_MAX_PX` | 9 / 20 | the range the fit may choose |
| [`NAV_LABEL_LS_PX`](../frontend/src/components/RetroNavbar/RetroNavbar.tsx) | 1 | letter-spacing accounted for in the measurement |
| [`NAV_PROBE_PX`](../frontend/src/components/RetroNavbar/RetroNavbar.tsx) | 100 | the off-screen probe font-size (width scales linearly) |
| [`NAV_LABEL_SAFETY_PX`](../frontend/src/components/RetroNavbar/RetroNavbar.tsx) | 2 | kept free so rounding cannot trigger an ellipsis |
| [`REFERENCE_FONT_SIZE`](../frontend/src/hooks/useFitTextSize.ts) / `FONT_SIZE_STEP` | 100 / 0.25 | `useFitTextSize`: measure once at 100 px, then step down by a quarter pixel |

**Toast stack:** width 430 px, `bottom: 28 + index * 150`, z-index 99999.

**Z-index ladder**: bottom to top.

| Layer | z-index |
|---|---|
| [Board piece, legal-move halo, chain badge, board burst anchor](../frontend/src/components/Board/Board.tsx) | 1 (30 when the move is legal), 31, 11 |
| [Clash overlay backdrop (card inside it)](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | 999 |
| [The card's dim capture burst, touch pads](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | 1000 |
| [Portrait gate](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) | 1100 |
| [Results modal](../frontend/src/components/ResultsModal.tsx), [navbar dropdown](../frontend/src/components/RetroNavbar/RetroNavbar.tsx) | 9999 (navbar's popover 10005) |
| [Notification toast](../frontend/src/components/NotificationToast/Toast.tsx) | 99999 |
| [Notification bell popover](../frontend/src/components/NotificationBell.tsx) | 100000 |


### 16. Audio

**Owner:** `frontend/src/utils/audio/audio.ts` 🖥️: one `RetroAudioEngine` (`retroAudio`), Web Audio, no audio
files. Every sound is a small oscillator/noise graph; the master gain multiplies each.

| Constant / method | Value | What it decides |
|---|---|---|
| [`volume`](../frontend/src/utils/audio/audio.ts) | 0.2 | master gain; each sound multiplies it (`×1.5` for the explosion, `×0.45` for ignition, `×0.5` for the printer) |
| [`muted`](../frontend/src/utils/audio/audio.ts) | false | session mute; `toggleMute()` flips it, `setVolume()` sets the gain |
| [`playUiBeep(freq = 440, duration = 0.08, type = 'square')`](../frontend/src/utils/audio/audio.ts) | 440 Hz, 80 ms, square | the UI blip; every call site passes its own frequency and length (`520`, `580`, `640`, `720`, `800`, `880`, `980`, `1100`, `1318`, `1760` are in use) |
| [`playLaserSound()`](../frontend/src/utils/audio/audio.ts) | 880 → 110 Hz, 150 ms | laser sweep |
| [`playCyberSlide()`](../frontend/src/utils/audio/audio.ts) | 180 → 740 Hz, 180–200 ms | slide open |
| [`playCyberAccept()`](../frontend/src/utils/audio/audio.ts) | 587.3 / 880 / 1174.6 Hz, 240 ms | accept chime |
| [`playCyberReject()`](../frontend/src/utils/audio/audio.ts) | 440 → 160 Hz, 160–180 ms | reject buzz; it also scores the switch warning 400 ms ahead of the flip |
| [`playIgnitionSound()`](../frontend/src/utils/audio/audio.ts) | 140 → 360 Hz, 140 ms | ignition |
| [`playExplosionSound()`](../frontend/src/utils/audio/audio.ts) | white noise, 250 ms, lowpass 1000 → 100 Hz | explosion |
| [`playPrinterSound()`](../frontend/src/utils/audio/audio.ts) | 14 pulses 110 ms apart, pitch `350 + (i % 4) × 110` Hz, closing beep 1200 Hz | the results receipt printing |
| [`playChatSend()`](../frontend/src/utils/audio/audio.ts) | squelch 35 ms at 2200 Hz (bandpass), then a 4 ms bandpassed key click at 3200 Hz opening each element of `.-` at 900 Hz sine (55 ms dot, 55 ms gap, 170 ms dash, 8 ms rise, 20 ms release), `volume × 0.5` | a chat line leaving the composer (23.7). The quietest tone in the engine, since it fires per line, and the only one that ramps in and out from a 0.0001 floor rather than using `playUiBeep`'s exponential tail. The key click is the transient that opens the cue, and the pair ends at 0.34 s inside the 0.40 s the cue holds |

The results modal drives its own print cadence on top of these: steps at `0, 80, 180, 290, 410, 540` ms
(`340 + (i % 3) × 60` Hz) and a final `880` Hz at `720` ms.


### 17. Browser storage

**Owners:** `frontend/src/store/storage.ts` 🖥️ (keys and readers), `frontend/src/store/types.ts` 🖥️
(`SETTING_DEFAULTS`), `frontend/src/i18n.ts` 🖥️ (language boot), `frontend/src/authRefreshLock.ts` 🖥️ (the
cross-tab lock).

| Key | Default / shape | What it holds |
|---|---|---|
| [`lr.lang`](../frontend/src/store/storage.ts) | `'en'` (one of `en`, `ms`, `fr`) | chosen language; read at boot so the first paint is already localized |
| [`retro_theme`](../frontend/src/store/storage.ts) | `'retro80'` (one of `retro80`, `retro70`; anything else falls back to `DEFAULT_THEME`) | theme id, written to `data-theme` on `<html>` and `<body>` and read through `THEME_BY_ID` |
| [`lr.activeMatch`](../frontend/src/store/storage.ts) | JSON `ActiveMatch` (`gameId`, `token`, `color`, `inviteCode`) | the navbar's rejoin banner |
| [`lr.seats`](../frontend/src/store/storage.ts) | JSON seat map | lobby → game handoff of seat colours/names |
| [`rulesShowOnStart`](../frontend/src/store/types.ts) | `true` (absent means on) | show the rules popup when a match starts |
| [`lr.authRefreshLock`](../frontend/src/authRefreshLock.ts) | JSON `{ owner, expiresAt }` | cross-tab refresh lock (`LOCK_TTL_MS` 10 s, §14) |

**Settings defaults: `SETTING_DEFAULTS`**, keyed `"<group>-<row>"`:

| Key | Default | Toggle |
|---|---|---|
| [`0-0`](../frontend/src/store/types.ts) | on | Sound effects |
| [`0-1`](../frontend/src/store/types.ts) | on | Music |
| [`1-0`](../frontend/src/store/types.ts) | on | Auto-roll |
| [`1-1`](../frontend/src/store/types.ts) | off | Fast animations |
| [`1-2`](../frontend/src/store/types.ts) | on | Move hints |
| [`2-0`](../frontend/src/store/types.ts) | on | Friend invites |
| [`2-1`](../frontend/src/store/types.ts) | off | Weekly recap |


---
---


## Contracts


### 18. Mirrored values

Every number or string that exists in more than one place **and cannot move to `common/`**, with the
file that owns it and the file that mirrors it. A change is not complete until the mirror is edited
too. The values that *can* move (the chat family, the 32 timings, the Wall Breaker hand) are no
longer mirrors: they are declared once in `common/src` ([the shared folder](#the-shared-folder)) and
copied at build time, so they have no row here.

| Value | Owner | Mirror | Note |
|---|---|---|---|
| Key grids `u i o h j k b n m` / `q w e a s d z x c` | ⚙️ [`clash.ts`](../backend/app/ludo-engine/src/clash.ts) | 🖥️ [`ClashOverlay.tsx`](../frontend/src/game/ClashOverlay/ClashOverlay.tsx) (touch decoys) | the sets are disjoint so a decoy cannot be the other side's key |
| [`CLASH_TARGET`](../backend/app/ludo-engine/src/clash.ts) 42 → bar 168 px | ⚙️ [`clash.ts`](../backend/app/ludo-engine/src/clash.ts) | 🖥️ `CLASH_BAR_WIDTH_PX` | 4 px per press |
| Safe squares `1, 9, 14, 22, 27, 35, 40, 48` | ⚙️ [`board-mapper.ts`](../backend/app/ludo-engine/src/board-mapper.ts) | 🖥️ [`Board.tsx`](../frontend/src/components/Board/Board.tsx) `SAFE_STAR_CELLS` | the eight stars |
| Colour offsets 0 / 13 / 26 / 39 | ⚙️ [`board-mapper.ts`](../backend/app/ludo-engine/src/board-mapper.ts) | 🖥️ [`boardGeometry.ts`](../frontend/src/game/boardGeometry.ts) `TRACK_OFFSET` | same modulo arithmetic |
| [`LOG_CAP`](../backend/app/ludo-engine/src/types.ts) 30 | ⚙️ `types.ts` | 🖥️ `game/types.ts` | the engine caps the stored log, the panel caps what it renders |
| Password 12–72 + character classes | 🗄️ [`dto/password.rules.ts`](../backend/src/auth/dto/password.rules.ts) | 🖥️ [`validatePassword.ts`](../frontend/src/validatePassword.ts) | the server is authoritative |
| Guest window 6 h + `guest:*` key shapes | 🗄️ [`guest-limit.service.ts`](../backend/src/match/guest-limit.service.ts) | ⚙️ [`redis.ts`](../backend/app/ludo-engine/src/redis.ts) (`GUEST_ABORT_WINDOW_S`, keys) | the engine writes counts, decides no limit |
| [`BOT_PREFIX`](../backend/src/common/botname-enforce.ts) `bot-` | 🗄️ `common/botname-enforce.ts` | ⚙️ `socket/auth.ts` | `bot-<color>` is a seat identity; the hash's `player<N>_isBot` is the only answer, the prefix is never a test |
| [`GUEST_TOKEN_PREFIX`](../backend/src/match/guest-token.util.ts) `g_` | 🗄️ `match/guest-token.util.ts` | ⚙️ `socket/auth.ts` | a mismatched prefix fails closed ("not found") |
| [`ENGINE_TOKEN_AUDIENCE`](../backend/src/match/engine-token.util.ts) `ludo-engine` | 🗄️ `match/engine-token.util.ts` | ⚙️ `socket/auth.ts` | a mismatch rejects every engine token |
| Turn order blue → red → green → yellow | ⚙️ [`COLORS` (`player-handler/turn.ts`)](../backend/app/ludo-engine/src/player-handler/turn.ts), `firstActiveColor` for the start gate | 🖥️ [`theme.ts`](../frontend/src/theme.ts) `SEAT_COLORS` | the rotation is colour order; a seat holds whatever colour it claimed, so a seat index never decides who moves first |
| Presence strings `online` / `playing` / `offline` | 🗄️ [`presence.service.ts`](../backend/src/presence/presence.service.ts) | 🖥️ [`theme.ts`](../frontend/src/theme.ts) `PresenceStatus` + `STATUS_KEYS` | the Redis value is the wire value |
| 16 achievement keys and thresholds | 🗄️ [`achievements.registry.ts`](../backend/src/achievements/achievements.registry.ts) | 🖥️ [`pages/Profile/Profile.tsx`](../frontend/src/pages/Profile/Profile.tsx) `ACHIEVEMENTS_DEF` | titles, icons and copy are client-side |
| CSRF cookie `csrf_token` | 🗄️ [`common/csrf.ts`](../backend/src/common/csrf.ts) | 🖥️ [`api.ts`](../frontend/src/api.ts) | a mismatch fails every write with `CSRF_TOKEN_INVALID` |
| [`GUEST_EVENTS`](../backend/app/ludo-engine/src/socket/auth.ts) allow-list (11 names) | ⚙️ `socket/auth.ts` | 🖥️ the guest client's emits (`Game.tsx`) | an event on one side only is refused |
| Seat hues `#ff007f` / `#00ff88` / `#ffe600` / `#00f0ff` | 🖥️ [`theme.ts`](../frontend/src/theme.ts) `COL.base` | 🖥️ [`pages/Lobby/Lobby.tsx`](../frontend/src/pages/Lobby/Lobby.tsx) and [`pages/Game/Game.tsx`](../frontend/src/pages/Game/Game.tsx) (`SEAT_HUES`), [`pages/LudoLobby/LudoLobby.tsx`](../frontend/src/pages/LudoLobby/LudoLobby.tsx) (`ROOM_AVATAR_HUES`) | three copies of the same four hexes |


### 19. Where a new constant goes

1. **A delay both builds count → `common/src/timing.constants.ts`** 📦, then `node
   scripts/sync-shared.mjs` in each tree (or any `build`/`dev`, which run it). Never declare it in a
   tree's own `timing.ts`: a second declaration is exactly what this folder exists to remove.
2. **A delay only the client shows → `frontend/src/game/timing.ts`** (clash, dice, path, burst,
   guards). A component-local timer constant stays in the component only if nothing else can ever
   read it.
3. **A rule the engine enforces → next to the rule** (`clash.ts` for the QTE, `board-mapper.ts` for
   geometry) and, if the client mirrors it, a row in §18. A rule the client also draws (the Wall
   Breaker hand) belongs in `common/src/clash.constants.ts` 📦 instead, because tuning it means
   tuning both.
4. **A limit or lifetime the backend enforces → the owning service's knob block** (`AUTH` in
   `auth.constants.ts`, `GUEST_LIMITS` in `guest-limit.service.ts`) or the shared table
   (`common/throttles.ts`, `common/scoring.ts`). Do not scatter a limit across controllers.
5. **A colour, token or size → a Tailwind class first, then `styles/tw.ts`, then a theme table
   (`styles/themes/*/theme.css`)**, and a row in §12 or §15. A static colour in an inline `style` is a defect
   when a utility could carry it); a raw hex in a component is a bug unless
   it is a one-off illustration (the board art, the burst's sparks).
6. **A string the user reads → `locales/*.ts`**, never a hard-coded constant in a component.
7. **When two files must agree and the value is not a knob, name the mirror in a comment** and add a
   §18 row, so the next reader does not have to rediscover the pair.


---
---


## Notes

- **The engine owns the moment; the client owns the picture.** The clash's phase changes come from the
  server's absolute deadlines. The client's `CLASH_*` windows drive what the card looks like and when a
  local animation ends, never whether a press counts or a turn advances.
- **A client-only number is not a contract.** `CAPTURE_FX_MS`, `CAPTURE_FX_CARD_OPACITY`,
  `CAPTURE_FX_AFTER_CARD_MS`, the dice brake's three constants and the toast timings exist only in the
  SPA; nothing server-side paces against them, so they can change in one edit.
- **Computed values are shown computed.** Where the code does the arithmetic (`2 * 1024 * 1024`,
  `7 * 24 * 60 * 60`, `2^n` ladders, `4 px × 42`), the table carries the result and the expression, so a
  change is a single edit in the owner and a single row here.
