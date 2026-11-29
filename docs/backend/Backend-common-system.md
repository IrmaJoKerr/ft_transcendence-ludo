# Backend Shared Helpers (`common`)

This document describes the shared origin, CSRF, Redis, channel, rate-limit and scoring helpers.

## Table of Contents

1. [Overview](#overview)
2. [Files](#files)
3. [Origin and CSRF gates](#origin-and-csrf-gates)
4. [Redis client lifecycle](#redis-client-lifecycle)
5. [Rate limits and the coded guard](#rate-limits-and-the-coded-guard)
6. [Pub/sub channel names](#pubsub-channel-names)
7. [Scoring and bot-name rules](#scoring-and-bot-name-rules)
8. [Dependencies](#dependencies)

## Overview

`backend/src/common/` is not a Nest module. It is the set of small, dependency-light
helpers that more than one feature module must agree on. Keeping them here prevents
the API's origin allow-list, CSRF token, channel names and scoring formula from
drifting between callers.

The folder has one Nest provider (`RedisClientLifecycle`) and otherwise exports pure
functions, constants and one guard class. Feature modules import what they need
directly; `app.module.ts` registers the global throttler guard.

## Files

| File | Role |
|------|------|
| [`origin.ts`](../../backend/src/common/origin.ts) | `originOf()`, `publishedOrigins()` and `originAllowed()`: the single browser-origin allow-list used by CSRF and the session socket. |
| [`csrf.ts`](../../backend/src/common/csrf.ts) | Signed double-submit CSRF middleware: token mint/verify, Origin/Referer allow-list, cookie issuance and the engine-callback exemptions. |
| [`redis-client.ts`](../../backend/src/common/redis-client.ts) | `REDIS_CLIENT` token, `createRedisClient()` factory and `RedisClientLifecycle` teardown provider. |
| [`channels.ts`](../../backend/src/common/channels.ts) | Every cross-process Redis channel name and key helper: rooms, friendship, match abandon, lobby chat and room chat. |
| [`throttles.ts`](../../backend/src/common/throttles.ts) | Route-level throttling tables, grouped by controller (`AUTH_THROTTLE`, `FRIENDS_THROTTLE`, `MATCH_THROTTLE`, `NOTIFICATION_THROTTLE`, `USER_THROTTLE`, `ACHIEVEMENTS_THROTTLE`). |
| [`scoring.ts`](../../backend/src/common/scoring.ts) | `POINTS_PER_PIECE`, `WIN_BONUS_PIECE` and `ratingDeltaFor()`, the pure rating formula used by the post-game path. |
| [`botname-enforce.ts`](../../backend/src/common/botname-enforce.ts) | `BOT_PREFIX` and `isReservedBotName()`: stops a human display name from masquerading as a bot. |
| [`throttler.guard.ts`](../../backend/src/throttler.guard.ts) | `CodedThrottlerGuard`: the global guard that returns a `{ code: 'RATE_LIMITED', message }` shape instead of the library's English-only body. |

## Origin and CSRF gates

### Origin allow-list

`publishedOrigins()` caches one set built from:

- `FRONTEND_URL`,
- `NGROK_FRONTEND_URL`,
- Vite's development origins (`localhost:5173`, `127.0.0.1:5173`),
- `https://<LAN_IP>:<HTTPS_PORT>` when `make lan` wrote `LAN_IP`.

`originAllowed()` compares the **serialized origin** exactly, never with a prefix or
suffix, so an evil subdomain cannot ride on an allowed host. A missing Origin is
allowed because a non-browser client still has to pass the CSRF token check (or,
for the socket, the JWT check).

### CSRF middleware

`csrfProtection()` protects every mutating `/api/` request with two independent
controls:

1. **Origin check**: the reported Origin (or Referer fallback) must be this host or a
   published origin.
2. **Signed double-submit**: the `csrf_token` cookie and `x-csrf-token` header must
   match and the cookie must carry a valid HMAC. The key is derived from
   `JWT_SECRET`, so no extra environment variable is required.

Engine callbacks (`/api/game/end`, `/api/game/:id/started`, `/api/game/:id/abandon`)
are exempt because they authenticate with `x-engine-key`, not a browser session.
Every other response carries a usable cookie, so the SPA can bootstrap from any API
call. The explicit `GET /api/auth/csrf` route mints its own token without a second
`Set-Cookie`.

## Redis client lifecycle

```ts
const REDIS_CLIENT = Symbol('REDIS_CLIENT');

createRedisClient(label?: string): Redis
```

The factory reads `REDIS_HOST`, `REDIS_PORT` and `REDIS_PASSWORD`, installs a bounded
retry strategy and logs connection errors. Modules inject `REDIS_CLIENT`; a
`RedisClientLifecycle` provider calls `quit()` on shutdown. Pub/sub clients are
created by the services that enter subscriber mode (`RealtimeBroadcaster`, the
engine's stores) because a subscribed ioredis connection cannot run ordinary
commands.

## Rate limits and the coded guard

`throttles.ts` is a table rather than numbers spread across controllers. Every
mutating route has a named entry, and the global 300/min default remains the
backstop for reads. Limits are per client IP, not per account.

`CodedThrottlerGuard` overrides the library's rejection body so the client receives
the same `{ code, message }` shape as every other API error and can localize
`RATE_LIMITED`.

## Pub/sub channel names

| Helper | Wire name | Purpose |
|--------|-----------|---------|
| `ROOMS_CHANGED_CHANNEL` | `rooms:changed` | A room changed; the realtime broadcaster recomputes one snapshot. |
| `friendshipChannel(id)` | `friendship:<id>` | One viewer-relative friendship record. |
| `MATCH_ABANDON_CHANNEL` | `match:abandon` | The engine finalizes a signed-out seat. |
| `chatPubSubChannel('lobby')` | `chat:lobby` | Public lobby chat fan-out. |
| `chatLogKey('lobby')` | `chat:lobby:log` | Public transcript list. |
| `chatSeqKey('lobby')` | `chat:lobby:seq` | Public transcript sequence. |
| `gameChatChannel(gameId)` | `game:<gameId>` | A match room's private chat channel. |

The engine keeps its own copy of the room-chat helpers because it cannot import the
backend tree; the shared names are a contract, not a shared package.

## Scoring and bot-name rules

`ratingDeltaFor({ piecesInGoal, rank, gameType })` adds one bonus piece for the
winner and pays half per piece in PvE. It is pure and has no database dependency.

`isReservedBotName(name)` rejects a human display name beginning with `bot-`, `bot `
or `bot_`, case-insensitively. A seat's bot status still comes from
`player<N>_isBot`, never from the id shape.

## Dependencies

- `secrets.ts`: `JWT_SECRET` for the CSRF HMAC and `REDIS_PASSWORD` for clients.
- `express` / `cookie-parser`: request and response types used by the middleware.
- `@nestjs/throttler`: the route tables and the base guard.
- No feature module imports `common` back, so this folder cannot create a cycle.

