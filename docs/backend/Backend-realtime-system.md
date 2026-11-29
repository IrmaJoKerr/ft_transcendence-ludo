# Backend Realtime Session Socket

This document describes the authenticated session socket, its events and its broadcaster channels.

## Table of Contents

1. [Overview](#overview)
2. [Files](#files)
3. [Connection](#connection)
4. [Events](#events)
5. [Broadcaster Channels](#broadcaster-channels)
6. [Core Logic / Flow](#core-logic--flow)
7. [Security Model](#security-model)
8. [Dependencies](#dependencies)
9. [Configuration](#configuration)

## Overview

The realtime module is the application's **authenticated session socket**. Every
signed-in tab holds one connection. It carries:

- presence (`presence:playing`, the socket itself is the liveness signal),
- the notification bell (`notification`, `notifications:unread`),
- the lobby and rejoin data (`rooms:list`, `rooms:mine`),
- friend changes (`friendship:changed`),
- the public lobby chat (`chat:send`, `chat:message`, `chat:history`),
- the site-wide online count (`counts:online`),
- forced sign-out (the account's room is disconnected).

It is separate from the Ludo engine's socket. The SPA holds both connections:

| Socket | Owner | Path | Purpose |
|--------|-------|------|---------|
| session socket | NestJS backend | `/ws-socket.io` (namespace `/ws`) | identity, presence, social state, notifications, chat |
| game socket | `ludo-engine` | `/socket.io/` | room membership and the authoritative game timeline |

The two paths are different by design, so one cannot collide with or impersonate the
other.

## Files

| File | Role |
|------|------|
| [`realtime.module.ts`](../../backend/src/realtime/realtime.module.ts) | Wiring: imports `AuthModule`, `PresenceModule`, `MatchModule`, `NotificationModule`, `ChatModule` and `BlockStateModule`; provides `SessionAuthService`, `RealtimeGateway` and `RealtimeBroadcaster`. |
| [`realtime.gateway.ts`](../../backend/src/realtime/realtime.gateway.ts) | The `/ws` namespace gateway: handshake gate, rooms, presence lifecycle, notification delivery, friendship routing, public-chat writes and per-socket block filtering. |
| [`realtime-broadcaster.service.ts`](../../backend/src/realtime/realtime-broadcaster.service.ts) | One Redis subscriber for session revocations, online count, rooms changes, friendship records and lobby chat; owns the rooms debounce/repair tick. |
| [`session-auth.ts`](../../backend/src/realtime/session-auth.ts) | `readCookie()`, `userFromPayload()` and `SessionAuthService.verify()`; uses the same `JwtService` rule as the HTTP strategy. |
| [`realtime.constants.ts`](../../backend/src/realtime/realtime.constants.ts) | Namespace, path, ping values, byte cap, event names and room-name helpers. |
| [`silent-event-rejection.filter.ts`](../../backend/src/realtime/silent-event-rejection.filter.ts) | Drops a rejected gateway payload without logging or replying. |
| [`dto/presence-playing.dto.ts`](../../backend/src/realtime/dto/presence-playing.dto.ts) | Required boolean body for `presence:playing`. |

## Connection

### Handshake

1. Socket.IO calls the gateway's `allowRequest` hook. The Origin must pass
   `originAllowed()` with `publishedOrigins()`, the same allow-list the CSRF
   middleware uses.
2. `SessionAuthService` reads the httpOnly `token` cookie from the handshake header,
   verifies it with the shared `JwtService` (issuer, API audience, HS256) and rejects
   a payload without a string `sub`.
3. A socket that fails never reaches `handleConnection`; the client receives
   `connect_error`.

Nothing about identity is taken from the handshake query string or from a
client-supplied payload.

### Connect

`handleConnection()` performs these steps in order:

1. Join `user:<userId>`: the account's own room, used for notifications and forced
   sign-out.
2. Join `friends:of:<userId>`: the friendship audience for that account.
3. Count the socket in the in-process `connected` map and seed its block set from
   `BlockStateService.blockedIds()`.
4. `PresenceService.openConnection()` records the connection and refreshes the
   presence row.
5. Emit `presence:hello`: the ack that says the connection is **counted**, not
   merely opened.
6. Emit `counts:online` from the presence cache when available.
7. Emit `notifications:unread` with the account's current bell.
8. Emit `chat:history` with the public transcript.

Steps 6-8 are repaired on every reconnect. A Redis failure in one read is logged and
does not refuse the socket.

### Disconnect

Only the closing socket leaves the `connected` set. When the account's last tab
closes, its block set is dropped. Presence is **not** deleted here: the row has a
TTL and `PresenceService` publishes the offline edge when it lapses, so a backend
restart cannot leave a user permanently online.

## Events

### Client → server

| Event | Payload | Purpose |
|-------|---------|---------|
| `presence:playing` | `{ playing: boolean }` | The account's in-a-match bit. Sent on game enter/leave and re-asserted on every connect. |
| `chat:send` | `{ text: string }` | Send one public line; the ack is a `ChatAck`. |

### Server → client

| Event | Payload | Purpose |
|-------|---------|---------|
| `presence:hello` | none | The socket is authenticated, in its rooms, counted and ready. |
| `notification` | notification frame | One notification, stored or transient. |
| `notifications:unread` | notification[] | The connect-time bell snapshot; the only read path for the bell list. |
| `counts:online` | `{ count }` | Site-wide online count, coalesced by presence. |
| `rooms:list` | viewer-relative lobby rows | Open rooms for this viewer, with `mySeat` applied. |
| `rooms:mine` | the account's seats | Rejoin data for the dock banner. |
| `friendship:changed` | `{ state, friend }` | One viewer-relative friendship record. |
| `chat:message` | `ChatMessage` | One live public-chat line after block filtering. |
| `chat:history` | `ChatMessage[]` | The public transcript, oldest first. |

Revocation is not an application payload: the broadcaster calls
`disconnectSockets(true)` on the account's `user:` room, and the client sees a
normal disconnect.

## Broadcaster Channels

| Redis channel | Subscription | Action |
|---------------|--------------|--------|
| `presence:count` | plain | Validate it as a finite number, then `emitCountsOnline()`. |
| `rooms:changed` | plain | Debounce 500 ms, read one match snapshot, diff each viewer's payload and emit only changes. A 30 s tick repairs a missed publish. |
| `chat:lobby` | plain | `parseChatRecord()`, then `emitChat()` with the sender's block list. |
| `auth:revoked:<userId>` | pattern | Disconnect only that account's room. |
| `friendship:<userId>` | pattern | Parse one viewer-relative record, update the chat block map and emit it to that account's friends room. |

The count/rooms/chat channels are plain subscriptions; revocations and friendship
records are pattern subscriptions. A user with no socket costs nothing and needs no
unsubscribe.

## Core Logic / Flow

### 1. Notification delivery

`NotificationService.setDeliverer()` is wired in `afterInit()`. The hub owns storage
and Redis; the gateway owns the final route:

- target `"all"` → `server.emit('notification', event)`;
- target `<userId>` → `server.in('user:<userId>').emit(...)`.

### 2. Room diff

`rooms:changed` carries no payload. `RealtimeBroadcaster` debounces a burst, reads
one `MatchQueryService.snapshot()`, derives each connected viewer's `rooms:list` and
`rooms:mine`, and compares the serialized pair with the last payload sent to that
viewer. Only changed viewers receive frames. The repair tick logs a warning when it
had to emit a diff, because that is the signal of a missing publish site.

Blocked pairs are folded once per flush and applied per viewer, so a room containing
somebody the viewer blocked does not appear in their list.

### 3. Friendship route

The publisher already builds `{ state, friend }` relative to the recipient. The
broadcaster only parses it, calls `gateway.noteBlockState()` to keep chat filtering
current, and emits it to `friends:of:<recipientId>`. No graph query runs in the
socket process.

### 4. Public chat

The write path is in `RealtimeGateway.onChatSend()` and the storage/publish path is
`ChatService`; the details live in
[Backend-chat-module.md](Backend-chat-module.md). The gateway's `emitChat()` is the
single fan-out point and skips blocked pairs in both directions.

### 5. Revocation

A refresh-token revocation publishes `auth:revoked:<userId>`. The broadcaster slices
the id from the channel and calls `gateway.disconnectUser(userId)`, which uses the
account's room rather than `disconnectSockets()` on the whole namespace.

## Security Model

- **Authentication:** httpOnly cookie, verified with the same issuer/audience/HS256
  rule as HTTP (`session-jwt.ts`). No token in a query string.
- **Origin:** the gateway-level `allowRequest` gate applies `originAllowed()` to raw
  upgrades as well as CORS, so a browser cannot bypass CORS with `new WebSocket`.
- **Rooms:** `user:` and `friends:of:` are joined from the verified handshake id, not
  from a client event. A crafted join cannot read another account's rows.
- **Payload size:** `WS_MAX_EVENT_BYTES` is 64 KB; the largest inbound event is one
  boolean or one chat line.
- **Validation:** gateway handlers declare their own `ValidationPipe`; rejected
  payloads are dropped by `SilentEventRejectionFilter` rather than logged once per
  packet.
- **Rate limiting:** HTTP throttling does not apply to sockets. Chat has a per-socket
  cooldown; `presence:playing` is edge-triggered.

## Dependencies

- `AuthModule`: JWT verification rule; `session-jwt.ts`.
- `PresenceModule`: connection bookkeeping and the online count.
- `MatchModule`: room snapshot for the diff.
- `NotificationModule`: storage plus the deliverer hook.
- `ChatModule`: public transcript storage and publish.
- `BlockStateModule`: seeds the chat filter.
- `friends/friendship-record.ts`: the payload guard for friendship records.

## Configuration

| Constant | Value | Why |
|----------|-------|-----|
| `WS_NAMESPACE` | `/ws` | Keeps the session socket separate from the engine's `/socket.io/`. |
| `WS_PATH` | `/ws-socket.io` | A distinct HTTP path, proxied by nginx. |
| `WS_PING_INTERVAL_MS` | 20 s | Socket.IO's own liveness ping. |
| `WS_PING_TIMEOUT_MS` | 20 s | Detection at ~40 s, under the 45 s presence TTL. |
| `WS_MAX_EVENT_BYTES` | 64 KB | Matches the engine's inbound cap. |
| `ROOMS_DEBOUNCE_MS` | 500 ms | Folds a burst of room publishes into one snapshot. |
| `ROOMS_REPAIR_TICK_MS` | 30 s | Repairs a missed `rooms:changed` publish. |

See also [Architecture.md](../Architecture.md#connection-liveness)
and [API-list.md](../API-list.md) for the wire-level contract.


