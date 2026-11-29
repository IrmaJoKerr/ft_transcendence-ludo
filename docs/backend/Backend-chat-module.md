# Chat Module

This document describes the public lobby chat, its storage and its socket events.

## Table of Contents

1. [Overview](#overview)
2. [Files](#files)
3. [Key Types](#key-types)
4. [Events](#events)
5. [Core Logic / Flow](#core-logic--flow)
6. [Data Model](#data-model)
7. [Failure Behaviour](#failure-behaviour)
8. [Dependencies](#dependencies)
9. [Configuration](#configuration)

## Overview

The chat module owns the **public lobby channel**. It is deliberately small: one
Redis list, one sequence key, one pub/sub channel, and no Prisma model. A message
is appended to Redis, published once, and fanned out by the session socket's
`RealtimeBroadcaster`. The transcript survives a backend restart because Redis runs
with AOF enabled.

The channel is social, not match-scoped. A room's private transcript is a different
subsystem owned by the Ludo engine (`game-chat.ts`, `room-chat.ts`) and stored under
`chat:game:<gameId>`. The two channels share the limits in
`common/src/chat.constants.ts`, but not their storage or their membership rules.

## Files

| File | Role |
|------|------|
| [`chat.module.ts`](../../backend/src/chat/chat.module.ts) | NestJS leaf module: provides and exports `ChatService`; imports `PrismaService` for the sender's display name. |
| [`chat.service.ts`](../../backend/src/chat/chat.service.ts) | Redis storage and fan-out: `append()`, `history()`, `publish()`, the `ChatMessage`/`ChatRecord`/`ChatAck` types, and `parseChatRecord()`. |
| [`dto/chat-send.dto.ts`](../../backend/src/chat/dto/chat-send.dto.ts) | Validation schema for `chat:send`; only the `text` type is checked there because length/spacing are answered with explicit ack codes. |

## Key Types

```ts
type ChatMessage = {
  id: string;          // "<channel>:<seq>", the total order and React key
  senderId: string;
  senderName: string;  // display name, read from the database at append time
  senderUsername: string;
  text: string;
  at: string;          // ISO timestamp
  ch: string;          // always "lobby"
};

type ChatRecord = {
  message: ChatMessage;
  senderBlocked: string[]; // the sender's block list, carried with the frame
};

type ChatAck =
  | { ok: true }
  | { ok: false; error: 'CHAT_EMPTY' | 'CHAT_TOO_LONG' | 'CHAT_COOLDOWN' | 'CHAT_UNAVAILABLE' };
```

`parseChatRecord()` is the broadcaster's guard. A malformed Redis payload is
dropped before it reaches a socket, so one bad value cannot make every client
render an unreadable row.

## Events

| Direction | Event | Purpose |
|-----------|-------|---------|
| client → server | `chat:send` | Send one line; answered with a `ChatAck`. |
| server → client | `chat:message` | One live line, after block filtering. |
| server → client | `chat:history` | The transcript, oldest first, sent on every connect/reconnect. |

There is no `join`/`part` event. Membership is the authenticated session socket:
every connected account can read and write the public channel, subject to the
per-socket cooldown and block filtering.

## Core Logic / Flow

### 1. Send

1. `RealtimeGateway.onChatSend()` receives `{ text }` through the gateway's explicit
   `ValidationPipe`.
2. The text is trimmed. Empty text returns `CHAT_EMPTY`; text over
   `CHAT_MAX_CHARS` returns `CHAT_TOO_LONG`.
3. `lastChatAt` holds one timestamp per socket. A second line inside
   `CHAT_COOLDOWN_MS` returns `CHAT_COOLDOWN` and is not stored.
4. `ChatService.append()` increments `chat:lobby:seq`, reads the sender's current
   display name and username from PostgreSQL, builds the message and pushes it onto
   `chat:lobby:log` with `LPUSH`, then trims the list to `CHAT_HISTORY` entries.
5. The gateway publishes `{ message, senderBlocked }` to `chat:lobby` through
   `ChatService.publish()`.
6. The gateway returns `{ ok: true }`.

The display name is read server-side, not taken from the socket payload. A rename
therefore appears on the next line, and a crafted frame cannot choose somebody
else's name.

### 2. Fan-out and blocking

`RealtimeBroadcaster` subscribes to `chat:lobby`. For each frame it calls
`parseChatRecord()` and then `RealtimeGateway.emitChat()`.

`emitChat()` walks the sockets on this process and skips a pair when either side
has blocked the other:

- `senderBlocked` travels **with** the frame, because a block is never announced to
  the side it hides from.
- The viewer's own block set is seeded at connect and kept current from
  `friendship:changed` records.

The filter is therefore local, needs no query per message, and works on an instance
that holds none of the sender's sockets.

### 3. Connect-time repair

On every `(re)connect`, `RealtimeGateway.handleConnection()` emits
`chat:history` after presence and notification setup. `ChatService.history()` reads
the newest `CHAT_HISTORY` entries with `LRANGE`, parses each line, drops malformed
lines and reverses the array so the UI receives oldest first. The client merges the
history and any live frame by message id, so an overlap is neither lost nor painted
twice.

## Data Model

| Key | Type | Purpose |
|-----|------|---------|
| `chat:lobby:log` | Redis list | The transcript, newest at the head, trimmed to `CHAT_HISTORY` (500). |
| `chat:lobby:seq` | Redis counter | Monotonic line id; gives the client a total order and a stable key. |
| `chat:lobby` | Redis pub/sub channel | Fan-out from the writer process to every broadcaster. |

The key helpers live in `backend/src/common/channels.ts`, so the engine-side room
chat and the backend-side lobby chat cannot invent different names.

## Failure Behaviour

- **Redis write fails:** the gateway releases the cooldown it already spent and returns
  `CHAT_UNAVAILABLE`; the line is not acknowledged as sent.
- **Redis publish fails:** `ChatService.publish()` logs and swallows the error. The
  line is already in the list, so the next connect repairs the transcript. A
  fan-out outage never fails the write that caused it.
- **Malformed stored line:** `history()` skips that line instead of failing the
  whole transcript.
- **Malformed pub/sub payload:** `parseChatRecord()` returns `null`, and the
  broadcaster drops it.

## Dependencies

- `RealtimeGateway` / `RealtimeBroadcaster`: the only production caller and the
  only reader of the pub/sub channel.
- `PrismaService`: sender display-name lookup.
- `BlockStateService`: seeds the socket-local block filter.
- `common/src/chat.constants.ts`: `CHAT_MAX_CHARS`, `CHAT_COOLDOWN_MS`,
  `CHAT_HISTORY`, `chatLength()`.

## Configuration

| Value | Value | Owner |
|-------|-------|-------|
| Maximum line | 300 UTF-16 units after trim | `common/src/chat.constants.ts` |
| Cooldown | 2 s per socket | `common/src/chat.constants.ts` |
| Lobby transcript | 500 lines | `common/src/chat.constants.ts` |
| Redis host/port | `REDIS_HOST` / `REDIS_PORT` (default `redis:6479`) | `ChatService` |
| Redis password | `REDIS_PASSWORD` | `secrets.ts` |

The session socket's transport constants (`WS_NAMESPACE`, `WS_PATH`, event names)
are owned by `backend/src/realtime/realtime.constants.ts` and documented in
[Backend-realtime-system.md](Backend-realtime-system.md).

