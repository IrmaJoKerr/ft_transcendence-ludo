# Architecture

This document describes the runtime topology, request paths, data stores and source layout of the application.

## Table of Contents

1. [Topology](#topology)
2. [Services](#services)
   - [One declaration for the constants two builds count](#one-declaration-for-the-constants-two-builds-count)
3. [Containers, images and volumes](#containers-images-and-volumes)
   - [Containers](#containers)
   - [Volumes](#volumes)
4. [The SPA build handoff](#the-spa-build-handoff)
5. [Request paths](#request-paths)
6. [Connection liveness](#connection-liveness)
   - [Client polling cadence](#client-polling-cadence)
7. [Data layer](#data-layer)
   - [PostgreSQL](#postgresql)
   - [Redis](#redis)
8. [Engine restart recovery](#engine-restart-recovery)
9. [Backend modules](#backend-modules)
   - [Auth flow](#auth-flow)
10. [Security and threat model](#security-and-threat-model)
    - [Security invariants](#security-invariants)
11. [Configuration (.env)](#configuration-env)
12. [Development and production paths](#development-and-production-paths)
13. [Make targets](#make-targets)
14. [Directory Layout](#directory-layout)

## Topology

The stack has eight Docker Compose services. Seven run in the default profile: a React single-page application (SPA) build and publish job, nginx with Transport Layer Security (TLS), the NestJS REST API, the standalone real-time game engine with an inline bot, PostgreSQL, Redis, and Prisma Studio. The eighth service, `frontend-dev`, is an optional Vite hot-module-replacement (HMR) server in the `dev` profile.

```mermaid
graph TB
    Browser["Browser"]

    subgraph net["transcendence_network"]
        nginx["nginx :443 + :444<br/>TLS · serves SPA"]
        backend["backend :3000<br/>NestJS API"]
        engine["ludo-engine :3001<br/>socket.io + inline bot AI"]
        db[("db :5432<br/>PostgreSQL 16")]
        redis[("redis :6479<br/>internal only")]
        fe["frontend<br/>long-running publisher<br/>rebuilds + republishes on frontend/src/ change"]
    end

    Browser -->|"https :8443 / tunnel :8444"| nginx
    nginx -->|"/api/*"| backend
    nginx -->|"/socket.io/*"| engine
    fe -->|"publishes dist/"| spa[("spa_dist volume")]
    spa -->|"read-only"| nginx
    backend --> db
    backend --> redis
    engine --> redis
    engine -.->|"BACKEND_URL"| backend
```

> **Note:** Auth endpoints use `@Controller('api/auth')`, so they are proxied
> through nginx like all other API routes. There is no direct browser→backend
> path for auth.


---
---


## Services

External access URLs are in the [README](../README.md) **Access** section. The full container, port and role breakdown is in [Containers, images and volumes](#containers-images-and-volumes). This section records the service-level details.

Each image is built from a `Dockerfile` in its service directory. `db` and `redis` wrap their official images with an init script that reads secrets before it starts the real process (`backend/app/postgres_16_db/`, `backend/app/redis/`).

### One declaration for the constants two builds count

`common/src` holds each value that more than one build reads: the chat family, the 33 timing constants (32 shared by both builds plus the room idle window), and the Wall Breaker hand. It is not a package and has no `package.json`. Each build keeps its own TypeScript root: `backend/tsconfig.json` has no `rootDir`, the engine sets `rootDir: ./src`, and `frontend/tsconfig.app.json` includes only `src`. No build can import a sibling folder. The values are therefore generated into each tree:

- `scripts/sync-shared.mjs` in each tree writes `common/src` into `src/__shared__`. The output is generated and gitignored. The script runs on `prebuild` and `predev`; `make shared` runs all three copies, and both `make build` and `make dev` depend on it.
- The images copy the files from `/common`. Compose names it as an additional build context (`additional_contexts: shared: ./common`) on every service that builds one of the affected trees: `backend`, `studio` (which reuses the backend image) and `ludo-engine`. Each Dockerfile runs `COPY --from=shared /src ./src/__shared__` before its build, so the tree's own `prebuild` finds the copy in place. The engine image also copies `scripts/`, because its Dockerfile selects `src/` and `tsconfig.json` rather than the whole tree.
- The two frontend services mount `./common:/common:ro`, because their `/app` tree is a bind mount rather than an image layer.
- `node scripts/sync-shared.mjs --check` compares the copies and fails on drift.

Values with one reader stay with that reader. Structural values (board topology, Redis and socket names, state types) stay mirrored, because they change only when both sides are redesigned together. The rule and the full list are in [Constant-list.md](Constant-list.md#the-shared-folder).

> **Bot seats:** The bot AI runs inside the `ludo-engine` process at `backend/app/ludo-engine/src/bot.ts`; it has no container of its own. Bot seats need no token. The backend writes them into the `match:*` hash as `bot-<color>`, and the engine fills those slots from the hash when a human joins. The seat identity (`username`) stays `bot-<color>`, while the lobby name becomes the shown label (`displayName`). The label travels from `botNames` in `POST /api/match/create`, to `player{n}_displayName` in the hash, to the engine seat's `displayName`, and finally to the client, which translates only the colour word. See [Backend-match-module.md](backend/Backend-match-module.md), [Ludo-engine-socket-system.md](ludo-engine/Ludo-engine-socket-system.md) and [Frontend-i18n-utilities-system.md](frontend/Frontend-i18n-utilities-system.md).

---


## Containers, images and volumes

Everything is defined in the root `compose.yaml`. Image names are `<project>-<service>`,
where `<project>` is the **compose project name**: by default the clone directory's
name, lower-cased and stripped of characters Docker doesn't allow. It is *not* fixed
in the repo (`compose.yaml` sets no `name:` and `COMPOSE_PROJECT_NAME` is unset), so
it differs per machine/checkout: a clone at `Team-submission-10Sep` builds
`team-submission-10sep-backend`, `team-submission-10sep-nginx`, etc. Every container
attaches to the `transcendence_network` bridge and reaches the others by service name.

### Containers

| Container | Image (base) | What runs inside | Host port → container port | Depends on |
|---|---|---|---|---|
| `db` | `…-db` (postgres:16-alpine) | `postgres_16_db-init.sh` validates `POSTGRES_PASSWORD`, then `exec`s the official postgres entrypoint → **PostgreSQL 16** | `127.0.0.1:5432 → 5432` | none |
| `redis` | `…-redis` (redis:7-alpine) | `redis-init.sh` writes `/tmp/redis.conf` (port 6479, AOF persistence, 256 MB LRU, `notify-keyspace-events Ex`) then `exec redis-server … --requirepass` → **Redis 7** | `127.0.0.1:6479 → 6479` | none |
| `backend` | `…-backend` (node:22-alpine) | `docker-entrypoint.sh` validates env → `prisma db push` (no `--accept-data-loss`) → `node dist/main.js` (**NestJS API** on 3000) | `127.0.0.1:3000 → 3000` | db (healthy), redis (healthy) |
| `studio` | `…-studio` (reuses the backend image) | `npx prisma studio --port 5555 --browser none`: **Prisma DB browser** over the `db` service (skips the backend entrypoint to avoid a `prisma db push` race condition) | `127.0.0.1:5555 → 5555` | db (healthy) |
| `ludo-engine` | `…-ludo-engine` (node:22-alpine) | `node dist/index.js`: **Socket.IO game engine + inline bot AI** on 3001 (clients reach it same-origin via nginx; the host port exists for local `npm run dev`) | `127.0.0.1:3001 → 3001` | redis (healthy) |
| `frontend` | `…-frontend` (node:22-alpine) | `publish.sh` builds the **React SPA**, publishes it into the `spa_dist` volume, then watches the bind-mounted `./frontend/src` (`/app/src` in the container) and `package.json` and republishes on change (long-running build job) | none | none |
| `frontend-dev` *(profile: dev)* | `…-frontend-dev` (node:22-alpine, `Dockerfile.dev`) | `dev.sh` syncs the shared copy, then **Vite dev server with HMR** over the bind mount | `8080 → 8080` | backend, ludo-engine |
| `nginx` | `…-nginx` (debian + nginx-extras) | `nginx.sh` waits for the backend health check, then `exec nginx -g "daemon off;"`: **TLS reverse proxy**: serves the SPA and proxies `/api/*` + `/socket.io/*` (engine) + `/ws-socket.io/*` (session socket). Two listeners share one server body (`conf/app.inc`): `:443` for direct clients, `:444` for the ngrok tunnel (loopback-published, resolves the real client IP) | `8443 → 443`, `127.0.0.1:8444 → 444` | frontend (healthy), backend, ludo-engine |

### Volumes

| Volume | Mounted into | Purpose |
|---|---|---|
| `db_data` | `db → /var/lib/postgresql/data` | PostgreSQL data directory: survives container recreates |
| `redis_data` | `redis → /data` | Redis persistence (AOF + RDB snapshots) |
| `spa_dist` | `frontend → /export` (write), `nginx → /usr/share/nginx/html:ro` (read) | The SPA build handoff: `frontend` builds into it, `nginx` serves it read-only |

The compose file also uses **bind mounts** (host paths, not volumes): `./frontend → /app`
on `frontend` / `frontend-dev` so Vite watches live source, and
`./nginx/conf/nginx.conf → /etc/nginx/nginx.conf` and
`./nginx/conf/app.inc → /etc/nginx/app.inc:ro` (the shared server body) so nginx
config can be edited without a rebuild.

### Network

`transcendence_network` (bridge): all containers attach to it; `db`, `redis`,
`backend`, `ludo-engine`, and `nginx` resolve each other by service name.


---
---


## The SPA build handoff

The frontend is **not** a server. It is a **long-running build-and-watch job**
(`frontend/publish.sh`):

1. On every boot it runs `npm install` (keeping the anonymous-volume `node_modules`
   in sync with the current lockfile), builds the SPA, and publishes the output
   into `/export`, the `spa_dist` named volume.
2. The build itself runs outside the bind mount (`BUILD_OUT_DIR=/tmp/dist-out`,
   `BUILD_PUBLIC_DIR=/tmp/public-safe`), because a Docker Desktop for macOS
   VirtioFS bug intermittently fails reads under `/app` (ENOLCK "Unknown system
   error -35"); each step is retried a few times before giving up. The failure is
   specific to the zero-copy syscall used by `fs.copyFileSync`, `cp` and `tar`:
   plain `read()`/`write()` (`cat`, `dd`) is unaffected. Both env vars are
   optional: unset, they fall back to the in-project `public/` and `dist/`, which
   is what local/host builds use.
3. It then watches `/app/src` and `/app/package.json` with `inotifywait`: `/app`
   is the bind mount of the repo's `./frontend`, so this is the SPA's own
   `frontend/src` (unrelated to `backend/src`), and republishes on every
   change. The container never exits.
4. `nginx` mounts `spa_dist` read-only at `/usr/share/nginx/html`.

Because `/app` is a bind mount and this container runs as root, every file the
`prebuild` sync writes into `/app/src/__shared__` would otherwise come out owned by
root **on the host**, and then the host user can neither delete that directory
(`make clean`, which also can't outrun a still-running watcher, so it tears the
containers down first) nor rewrite it (`make shared` starts with `rmSync` of the
target). `hand_back_copies` in `publish.sh` therefore chowns each fresh copy to
whoever owns `/app`, the host user by construction, so no uid is passed in and a
machine whose uid isn't 1000 is fine. `frontend-dev` does the same in `dev.sh`,
which is why that service runs a script rather than `npm run dev` directly: it syncs,
hands the copy back, then starts Vite with the `predev` hook suppressed so the second
sync cannot undo the ownership. Both are best-effort: a refused `chown` (an
id-mapped mount, say) logs nothing and never fails a build.

`nginx` gates on `depends_on: frontend: condition: service_healthy`: the health
check is `test -f /export/index.html` (retries 20 over about 30 s), so it cannot start
against an empty document root on first boot.

> A failed rebuild does **not** take the site down: `publish.sh` explicitly checks
> the build result and, on failure, keeps the last good build in `/export` rather
> than wiping it. The log line `📦 SPA published to spa_dist` is the success
> marker; a `❌ Build failed` line means the last good build in `/export` is still
> being served. Fix the error and save again.

The nginx config is **bind-mounted** from `nginx/conf/nginx.conf` and
`nginx/conf/app.inc` (the shared server body), so config edits need only a
container restart, not an image rebuild. The `Dockerfile` also `COPY`s both as a
fallback so the image stays runnable standalone.


---
---


## Request paths

```mermaid
flowchart LR
    B[Browser] -->|HTTPS :8443 or tunnel :8444| N[nginx]
    N -->|/api/*| A[NestJS API :3000]
    N -->|/socket.io/*| E[Ludo engine :3001]
    N -->|/ws-socket.io/*| A
    N -->|static files| S[SPA in spa_dist]
    E -->|Redis Pub/Sub| R[(Redis)]
    A -->|Redis Pub/Sub| R
```

**Static files and SPA routes.** `https://localhost:8443/*` reaches nginx, which uses `try_files $uri $uri/ /index.html`. Client-side routes therefore work on deep links. `frontend/src/router.tsx` is a custom `window.location` router, not React Router.

**API.** `https://localhost:8443/api/*` reaches `proxy_pass http://backend:3000`. nginx preserves the `/api` prefix, so each controller includes `api/` in its own decorator. `backend/src/main.ts` sets no global prefix.

**Auth.** Open Authorization (OAuth) 2.0 callbacks and password sessions share the `api/` prefix: `@Controller('api/auth')` includes it, so `/api/auth/*` reaches backend:3000 through nginx. OAuth callbacks are browser-facing. Each provider is registered with a callback URL such as `https://localhost:8443/api/auth/github/callback`, and the ngrok variants use the `*.ngrok-free.dev` origin. The provider redirects the browser through nginx to backend:3000. The callback and strategy set is selected per request from the `Host` header by `isTunnelRequest` in `backend/src/secrets.ts`. See [deploy/Tunnel.md](./deploy/Tunnel.md).

**Game realtime.** The SPA connects to `socket.io` on its own origin. nginx and the Vite development proxy forward `/socket.io/` to `ludo-engine:3001` through `connectSocket` in `frontend/src/socket.ts`. The browser never learns the engine hostname or port. The bot AI runs inside the engine process.

**Session realtime.** The backend runs a per-tab session socket in the `/ws` namespace on path `/ws-socket.io` (`backend/src/realtime/`). The handshake authenticates with the same httpOnly `token` cookie as the API, never with a token that page scripts can read. nginx and the Vite development proxy forward `/ws-socket.io/` to `backend:3000`, so the socket is same-origin. It carries every server push:

- presence, derived from the connection itself;
- the lobby and rejoin banner (`rooms:list` and `rooms:mine`);
- friend-list rows (`friendship:changed`);
- notifications (`notification`) and the unread snapshot on every connect.

Session revocation closes the revoked account's sockets. The application has no Server-Sent Events (SSE) stream and no polling transport.

---

## Connection liveness

The socket transport verifies long-lived state with its own ping and pong. No application-level heartbeat exists.

| Direction | Constant | Definition | Purpose |
| --- | --- | --- | --- |
| **client to server** | `WS_PING_INTERVAL_MS` / `WS_PING_TIMEOUT_MS` (20 s / 20 s) | `backend/src/realtime/realtime.constants.ts`, passed to the Socket.IO server options on the `/ws` namespace | Detects a dead client at about 40 s, under the 45 s `PRESENCE_TTL_S`. A closed tab closes its socket before its presence row lapses, so every client-visible transition comes from a `disconnect`. `PresenceService` refreshes the row every 20 s while the socket lives. The client sends no heartbeat message; `presence:playing` reports state, not liveness. |

The ping also keeps the tunnel open. ngrok closes a connection that carries no traffic, and the ping travels in both directions. A quiet socket therefore stays alive without an application keep-alive or a held HTTP response.

A backend restart cannot leave a user shown as online. The presence row has a time-to-live (TTL), and the socket refreshes it. When the restart stops the refresh, the row expires within 45 s and the connection set `presence:conns:<userId>` expires with it. The offline notification edge is per process, so a restart can lose that push but not the state. The next `/api/friends` read returns the current state.

### Client polling cadence


The client has no periodic state polling. The lobby and rejoin banner use `rooms:list` and `rooms:mine` over the session socket. Friend lists use `friendship:changed`. Presence uses the socket connection as its liveness signal. The only remaining timer is `ACCESS_TOKEN_REFRESH_MS`, which refreshes authentication ahead of expiry.

Presence has no cadence. The session socket pings every 20 s, waits 20 s for a reply, and the backend refreshes the presence row every 20 s. `presence:playing` is sent on a state transition and on every reconnect.

Rooms use one snapshot per `rooms:changed` burst. The backend broadcaster debounces the burst by 500 ms, derives each viewer's `rooms:list` or `rooms:mine` from the snapshot, and emits only payloads that changed. A 30 s repair tick recomputes the snapshot and counts any diff it had to emit. Redis `SCAN` runs once per human action instead of twice per user every 5 s, and an idle client sends nothing.

Friendships bypass the diff. The publisher knows which pair changed, builds one viewer-relative record per recipient (`{ state, friend }`), and publishes it to `friendship:<recipientId>`. The broadcaster routes the record to that account's `friends:of:` room without a query. The publisher builds nothing when neither recipient has a live presence row. The client re-reads `GET /api/friends*` only on mount, socket reconnect and window focus. An idle session therefore sends no request and receives no frame.

The public chat channel is filtered per person. A line reaches `chat:lobby` after `INCR chat:lobby:seq` creates its id and `LPUSH` plus `LTRIM 0 49` writes it to `chat:lobby:log`. The broadcaster sends the frame to sockets on its own instance and skips a pair when either side has blocked the other. The recipient's own blocks are seeded at connect and kept current by `friendship:changed`. The sender's block list travels with the frame, because the application never announces a block to the side it hides. A new socket receives `chat:history` at connect, so the transcript survives a reload without a second request.

---


## Data layer

### PostgreSQL

Prisma manages the PostgreSQL schema at `backend/prisma/schema.prisma`.

**Models:** `User` (identity, avatar, language), `PlayerStats` (rating, record, streaks and lifetime counters), `MatchHistory` (one row per seat per match, completed or abandoned), `Account` (OAuth provider links), `Achievement` (16 achievement flags) and `Friendship`.

**Enums:** `FriendshipStatus`, `PlayerColor`, `GameType` and `MatchStatus`.

`PlayerStats` records what a player earned, so only a completed match changes it. `MatchHistory` records what happened, so a seat that left before another player won still keeps a row: `status: 'ABANDONED'`, `rank` equal to the room's player count, `ratingDelta: 0` and the tallies at departure. A profile can therefore show an unfinished game without changing a rating.

`backend/docker-entrypoint.sh` applies the schema with `npx prisma db push` on every boot, without `--accept-data-loss`. The runtime uses `db push`, not `migrate deploy`, so `schema.prisma` remains the single source of truth. No `migrations/` history is kept. Without the data-loss flag, drift that would drop or narrow a column makes the push fail and the container refuse to boot. A fresh database and additive changes still apply.

`DATABASE_URL` comes from the root `.env` through compose's `env_file:`. In the backend container, compose's `environment:` override supplies `CONTAINER_DATABASE_URL` with the service host `@db:5432` before the app boots. The plain `.env` `DATABASE_URL` holds the host-side URL (`@localhost:5432`) for scripts outside Docker. The two URLs are not interchangeable. See `backend/prisma.config.ts`.

### Redis

Redis serves eight purposes:

- **Leaderboard cache:** `LeaderboardRedisService` stores sorted sets keyed `leaderboard:{mode}` and backfills them from PostgreSQL when a set is empty. A Redis outage surfaces as an error.
- **Live game state:** `MatchService` and the engine's `RedisGameStore` hold the full `GameState` and the match hash's durable `idleSince` stamp. This state is the engine's system of record after a restart. See [Engine restart recovery](#engine-restart-recovery).
- **Presence:** `presence:<userId>` holds `online` or `playing` with a 45 s TTL, refreshed by the account's live session socket on a 20 s server-side timer. `presence:conns:<userId>` holds that account's socket ids with the same TTL. The `presence:count` channel carries the badge number (`PresenceService`). See [Connection liveness](#connection-liveness).
- **Notifications:** Pub/Sub channels `notify:<userId>` bridge a stored notification to the session socket (`NotificationService` to the gateway's `user:` room). The bell uses `notif:<userId>` (a hash of id to frame JSON) and `notif:<userId>:unread` (a sorted set of unread ids scored by `createdAt`). Both expire after 14 days, hold at most 60 entries and lose entries as they are read.
- **Avatar metadata cache:** `AvatarMetaService` stores the hash `avatar:<userId>` with `{ has, style, v }`. The user and auth services write it only after the PostgreSQL write succeeds. The ludo-engine reads it at seat join because the engine has no database access. Profile reads (`/me` and a profile page) repair it from PostgreSQL: read first, write only when `has` or `style` diverges. A missed write or an eviction therefore converges on the next read without creating a new version per view. A missing entry means no photo, so no client requests one. See [Avatar-system.md](./Avatar-system.md).
- **Auth state:** `refresh:<tokenHash>` maps a refresh token to a user with a 7-day TTL. `sessions:<userId>` lists the sessions that revoke-all walks. The single-use keys `verify:<tokenHash>`, `reset:<tokenHash>` and `2fa:<pendingTokenHash>` hold verification, reset and two-factor challenges. The staged email-change pair `emailchange:<tokenHash>` and `emailchange:user:<userId>` belongs to `SessionService` and `TwoFactorService`. The reverse pointer's TTL is the change deadline; its Redis key-expiry event is what `MailService` subscribes to when it emails the old address after a staged change lapses.
- **Guest mode:** `guesttok:<sha256(token)>` holds `{ gameId, color, mode, ip }` with a 1 h TTL. It is how the engine resolves an anonymous seat because a guest has no signed token. The budgets around it are the per-address counters `guest:mint:`, `guest:abort:` and `guest:live:`, all keyed by the hashed address, plus the global `guest:rooms:live`. The engine writes the abort count and frees the live slots; the backend decides every limit. See [Guest-mode.md](./Guest-mode.md).
- **Room channel:** `chat:game:<id>:log` is a list with `LPUSH` and `LTRIM` to 1,000 lines. `chat:game:<id>:seq` supplies ids through `INCR`. Both live for the state's 86,400 s. They sit beside `game:<id>`, not inside it, so a chat eviction can cost a transcript but never a game. Only a PvP room creates them. The engine owns both keys and the fan-out to its room socket set, filtered per seat. The backend reads the list only when it writes a row's transcript, and the engine publishes nothing on `game:<id>` for that read. Two channels cross the process boundary: `blocks:changed` from backend to engine when an account blocks or unblocks another, and the room's `chat:message` frames from engine to clients through its existing `game:*` broadcaster.

Redis runs on internal port **6479** with `requirepass` sourced from `REDIS_PASSWORD`. `redis-init.sh` writes that value to `/tmp/redis.conf`. Every backend service that opens a Redis connection authenticates with `secret('REDIS_PASSWORD')`: leaderboard, presence, auth (session, two-factor and the email-change expiry subscription), friends, match (creator, player, query and postgame), notification, and the avatar metadata cache. The engine is a separate process, so `RedisGameStore` and `RedisBroadcaster` read `process.env.REDIS_PASSWORD` directly.

For durability, `redis-init.sh` writes `appendonly yes` with `appendfsync everysec`, an append-only file (AOF) with a Redis database (RDB) preamble on rewrite and auto-rewrite at 100 percent of 64 MB into `dir /data` (the `redis_data` volume). The RDB `save` lines remain as the cold-restore path. Every family above therefore survives a container restart, including the notification bell. A `FLUSHALL` or an eviction still clears a key. The 256 MB `allkeys-lru` (least recently used) cap is deliberate: live usage is about 1.6 MB, so an eviction is reachable only through an unbounded key family, never through traffic. `volatile-lru` would protect nothing because every important family already carries a TTL. If the cap is reached, raise `maxmemory` first, then find the leaking key family.

---


## Engine restart recovery

Redis is the ludo-engine's system of record. A room resumes from `game:{gameId}` (the full `GameState`) and `match:{gameId}` (seats, status and the `idleSince` stamp). The engine process is therefore stateless across a restart. It keeps a cache with timers: one `RoomContext` per awake room (human seat bindings, the idle-lobby window and post-game teardown), held in the server's `RoomRegistry`.

A restart or a Redis outage empties that cache. A bot turn would then stop because `LudoBot.takeTurn` does not retry a failed state load, and the game would wait for a bot that is no longer asking. The engine therefore runs one **wake pass** (`SocketServer.wake()`) that replays the durable deadlines and then sleeps.

| Trigger | Where |
| --- | --- |
| Boot | `start()`, after the awaited `store.connect()` |
| Redis reconnect | `store.onReady()`, the Redis `ready` event, as a fire-and-forget call |

The pass walks `game:*`, rebuilds each room's `RoomContext` from the persisted state, expires grace windows whose deadline has passed, re-arms a bot turn when the persisted turn seat is a bot (`isBotSeat`), re-arms the post-game timer of a finished room, and settles the idle window of a `WAITING` room below quorum. It then walks `match:*` through `IdleLobbyWatcher.sweepAll()`, which covers rooms with no game state: created but never joined, or dropped below quorum by a backend-only departure. `wakeInFlight` skips an overlapping pass, and every action re-validates against live state, so replaying a settled deadline is a no-op.

Steady state has no periodic scan. Each deadline is armed by the event that creates it (a join, a departure or a game end), so no interval runs in the background. `join_game` is refused when the match hash is missing or `ABORTED` (`MATCH_GAME_NOT_FOUND`), so a client cannot enter a room the engine has abandoned.

See the wake pass in [Ludo-engine-socket-system.md](./ludo-engine/Ludo-engine-socket-system.md) and the `idleSince` stamp in [Ludo-engine-redis-system.md](./ludo-engine/Ludo-engine-redis-system.md).

---


## Backend modules

`backend/src/app.module.ts` composes ten feature modules:

| Module | Route prefix | Responsibility |
|---|---|---|
| `AuthModule` | `/api/auth` | Local and Google/GitHub/42 OAuth, two-factor authentication (2FA), email verification, password reset, refresh tokens |
| `UserModule` | `/api/user` | Profile, avatar, game history |
| `FriendsModule` | `/api/friends` | Requests, accept/decline, block |
| `LeaderboardModule` | `/api/leaderboard` | Rankings and Redis sorted sets, with a PostgreSQL backfill when the set is empty; a Redis outage surfaces as an error |
| `AchievementsModule` | `/api/achievements` | 16 Ludo achievements |
| `StatsModule` | `/api/stats` | The player's single `PlayerStats` row with lifetime totals |
| `MatchModule` | `/api/match`, `/api/game` | Matchmaking (player versus player, player versus environment and hotseat), game lifecycle, and the public guest route `POST /api/match/guest` |
| `PresenceModule` | none | Online, offline and playing tracking on the session socket; no HTTP routes |
| `NotificationModule` | `/api/notifications` | The bell's two write routes; frames and the unread snapshot use the session socket, and storage is the `notif:` key pair in Redis |
| `RealtimeModule` | none | Session socket gateway, room snapshots, friendship updates, notifications and public chat |

### Auth flow

1. `GET /api/auth/{google,github,42}` uses a Passport guard to redirect the browser to the provider.
2. The provider redirects the browser to the callback URL from `.env`: `{GOOGLE,GITHUB,FORTYTWO}_CALLBACK_URL` or the `NGROK_*` variant. The matching Passport strategy reads the value at boot through `requireSecret()`.
3. The strategy finds or creates the `User` and `Account` rows, and `AuthService` validates the user.
4. With 2FA enabled, the backend emails a code and redirects the browser to `{frontend-url}/2fa?token={pendingToken}` on the origin where the request arrived.
5. Without 2FA, the backend issues a short-lived access token (15 min) and a long-lived refresh token (7 days) as `httpOnly`, `sameSite: lax` cookies named `token` and `refresh_token`.
6. The browser is redirected to `{frontend-url}/home`; locally this is `https://localhost:8443/home`.
7. `JwtStrategy` reads the access token as a JSON Web Token (JWT) from `req.cookies`; `cookieParser()` in `main.ts` makes that value available.
8. When the access token expires, the SPA calls `POST /api/auth/refresh` with the `refresh_token` cookie and rotates the session without user interaction.
9. Every mutating `/api` call, including refresh and logout, carries a Cross-Site Request Forgery (CSRF) token in `X-CSRF-Token` matching the script-readable `csrf_token` cookie and must come from an allowed origin (`common/csrf.ts`). The SPA bootstraps the cookie from `GET /api/auth/csrf` and retries once if the token rotates.

---


## Security and threat model

The wider set of hardening measures, from the network edge inward, is in [Security_measures.md](Security_measures.md). This section covers the one channel where a client acts directly on live game state, so the application treats it as a boundary rather than a trusted caller. The boundary rests on three properties:

- **The engine is reachable only same-origin.** `ludo-engine` publishes `127.0.0.1:3001` only. The browser connects to `/socket.io/` on its own origin, and nginx proxies that path. A loopback connection alone never reaches a game.
- **Every socket holds a credential, and the credential names the room and seat.** A signed-in player presents a match token that the backend mints only for a seat the caller still owns, in a game the engine has neither started nor finalized. A guest presents the opaque `g_` token minted with its room. The client's `join_game` arguments are fallbacks only.
- **The handshake is bounded before authentication.** The engine accepts only origins on its Cross-Origin Resource Sharing (CORS) allow-list (`FRONTEND_URL` and `NGROK_FRONTEND_URL`) and refuses to boot when the list is empty instead of falling back to `origin: '*'`. Events are capped at 64 KB. One account may hold at most four sockets. The engine pings every 10 s and closes a socket that takes more than 15 s to answer. A socket that drains its 20-events-per-5 s bucket is closed.

### Security invariants

- A session access token is bound to the API. It carries `iss: 'ft_transcendence'`, `aud: 'ft_transcendence-api'`, `HS256` and a string `sub`. An engine token (`aud: 'ludo-engine'`) or an OAuth-link token (`aud: 'oauth-link'`) lacks that audience, so it never opens a `JwtAuthGuard` route. See [backend/Backend-auth-module.md](backend/Backend-auth-module.md), Token scope.
- A match token is signed with `ENGINE_JWT_SECRET`, carries `aud: 'ludo-engine'`, uses `HS256` and has a 24 h `exp`. The engine rejects every other token, including a session access token, which has neither the audience nor the signature.
- A guest token is opaque (`g_…`), not a JSON Web Token (JWT). The engine resolves `guesttok:<sha256(token)>` from Redis and sets `socket.data.isGuest`. The token opens no `JwtAuthGuard` route, and the player branch is unreachable because the handshake branches on the prefix first.
- `POST /api/match/guest` is public by design and has no `JwtAuthGuard`. The body is a data transfer object (DTO) class, the mode is forced to `pve`, and the seat is server-assigned. The route is bounded by the nginx `guest` zone, its own `@Throttle`, and the per-address and global counters in `GuestLimitService`.
- A guest room writes nothing durable. `isGuest=true` in the match hash suppresses both engine callbacks, so no `MatchHistory` row, `PlayerStats` counter or leaderboard entry exists. The abort path only increments `guest:abort:<sha256(ip)>` and frees the live slots.
- A guest socket uses an allow-list (`GUEST_EVENTS`): the game events plus `join_game`, `end_game`, `leave_game` and `disconnect`. `player_ready`, `update_modifiers` and every other event are dropped without a disconnect.
- `join_game` binds the socket to the room and colour named by the token (`tokenGameId`, `tokenColor`). The client's arguments are fallbacks only.
- A socket holds a room and seat binding only while its join is accepted. A refusal or a takeover clears `socket.data.gameId` and `playerColor` through `detachSocket()`, so a later `disconnect` cannot disturb a live seat.
- The backend mints a token only when the caller's seat is not `exited` in the engine state and the engine has not started the game. It never trusts the `match:*` hash on its own.
- `POST /api/match/create` never rewrites an existing room hash. A reusable lobby is returned unchanged.
- A socket is bounded before authentication. Only origins on the `CORS_ORIGIN` allow-list complete a handshake. Events are capped at 64 KB, one account may hold at most four sockets, and a socket that drains its 20-events-per-5 s bucket is closed and follows the ordinary disconnect path.
- The engine's CORS allow-list is never empty at runtime. `parseAllowedOrigins('')` returns `[]`, and `start()` exits on `[]` rather than widening to `*`.
- `POST /api/game/end`, `POST /api/game/:id/started` and `POST /api/game/:id/abandon` compare `X-Engine-Key` with `verifySecret()`. Both sides hash the key with SHA-256 and compare it with `timingSafeEqual`. The key has no default on either side.
- `GET /api/games/rooms` is caller-scoped. A started room is visible only to the holder of a reclaimable seat in it (`mySeat`).
- The engine's state readers fail open. A missing or unreadable `game:<gameId>` returns `false`, so a bad read hides no legitimate seat and locks no legitimate room.

The engine rules and token lifecycle are in [ludo-engine/Ludo-engine-socket-system.md](ludo-engine/Ludo-engine-socket-system.md). The seat gates that decide whether a match token is issued are in [backend/Backend-match-module.md](backend/Backend-match-module.md).

---


## Configuration (.env)

The [README](../README.md) **Configuration (.env)** section covers the `.env` layout, the `make env` pipeline and OAuth setup. This section records the implementation details.

All configuration lives in the root `.env`, with one `KEY=VALUE` per line. Containers load it through compose's `env_file:`. Host-side scripts load it through dotenv. `backend/src/secrets.ts` is the single lookup point over `process.env`: `secret(name)` returns `undefined` when a value is unset, and `requireSecret(name)` throws at boot when a value is missing. The remaining `${...}` entries in `compose.yaml` are non-secret topology values with defaults.

Two host ports are hardcoded in `compose.yaml` and are not read from `.env`:

- `8443` maps to container port `443` for nginx's direct TLS listener and is published on every interface.
- `127.0.0.1:8444` maps to container port `444` for the ngrok tunnel listener and is published on loopback only.

`HTTPS_PORT` and `NGROK_PORT` in `.env` mirror those values for host-side scripts and printed URLs in `make all`, `make lan`, `make tunnel`. Editing them in `.env` does not move either publish. Neither publish depends on a compose profile, so `8444` is open in every mode, with or without a tunnel. The stack fails to start when either port is already in use.

## Development and production paths

The [README](../README.md) **Development mode** section covers the two modes and their URLs and ports. This section records the implementation detail.

`frontend-dev` bind-mounts `./frontend:/app` with an anonymous volume over `/app/node_modules`, so the image dependencies are not shadowed by the host. Vite uses `usePolling` in a container. Docker Desktop on macOS does not deliver inotify events through bind mounts, and HMR never fires without polling. `make dev` still starts nginx, so the production path remains available while you work against HMR.

## Make targets

The [README](../README.md) **Commands** section lists the make targets.

---

## Directory Layout

Each entry links to a repository file. Folder headings show the hierarchy and are not links.

### Root and shared files

- [`compose.yaml`](../compose.yaml): Docker Compose services, networks and volumes.
- [`Makefile`](../Makefile): build, run, development, tunnel and LAN targets.
- [`.env.example`](../.env.example): configuration template validated by `make env`.
- [`.gitignore`](../.gitignore): generated, local and planning paths excluded from Git.
- [`LICENSE`](../LICENSE): GPL-3.0 license text.
- [`README.md`](../README.md): project overview, setup, module list and documentation index.
- [`common/src/chat.constants.ts`](../common/src/chat.constants.ts): chat lengths, cooldown, history sizes and `chatLength()`.
- [`common/src/timing.constants.ts`](../common/src/timing.constants.ts): the 33 timing constants, including the room idle window.
- [`common/src/clash.constants.ts`](../common/src/clash.constants.ts): tablet tap weight and Wall Breaker hand limits.

### nginx

- [`nginx/Dockerfile`](../nginx/Dockerfile): nginx image with the configuration and entrypoint.
- [`nginx/nginx.sh`](../nginx/nginx.sh): waits for backend health, then starts nginx.
- [`nginx/conf/nginx.conf`](../nginx/conf/nginx.conf): TLS listeners, rate limits and upstreams.
- [`nginx/conf/app.inc`](../nginx/conf/app.inc): shared server body for the direct and tunnel listeners.

### Backend service

- [`backend/Dockerfile`](../backend/Dockerfile): NestJS API image.
- [`backend/docker-entrypoint.sh`](../backend/docker-entrypoint.sh): validates the environment, applies the Prisma schema and starts the API.
- [`backend/package.json`](../backend/package.json): backend dependencies and scripts.
- [`backend/tsconfig.json`](../backend/tsconfig.json): backend TypeScript configuration.
- [`backend/nest-cli.json`](../backend/nest-cli.json): NestJS build configuration.
- [`backend/prisma.config.ts`](../backend/prisma.config.ts): Prisma host and container URL selection.
- [`backend/src/main.ts`](../backend/src/main.ts): application bootstrap, body parsers, cookies, CSRF and health route.
- [`backend/src/app.module.ts`](../backend/src/app.module.ts): root module and feature-module wiring.
- [`backend/src/prisma.service.ts`](../backend/src/prisma.service.ts): Prisma client lifecycle.
- [`backend/src/secrets.ts`](../backend/src/secrets.ts): environment lookup and secret verification.
- [`backend/src/throttler.guard.ts`](../backend/src/throttler.guard.ts): coded rate-limit responses.
- [`backend/src/common/csrf.ts`](../backend/src/common/csrf.ts): origin and signed-token checks.
- [`backend/src/common/origin.ts`](../backend/src/common/origin.ts): frontend origin resolution.
- [`backend/src/common/redis-client.ts`](../backend/src/common/redis-client.ts): Redis client creation.
- [`backend/src/common/channels.ts`](../backend/src/common/channels.ts): Pub/Sub channel names.
- [`backend/src/common/scoring.ts`](../backend/src/common/scoring.ts): rating and score rules.
- [`backend/src/common/throttles.ts`](../backend/src/common/throttles.ts): per-route rate limits.
- [`backend/src/common/botname-enforce.ts`](../backend/src/common/botname-enforce.ts): reserved bot-name checks.
- [`backend/src/i18n/email-messages.ts`](../backend/src/i18n/email-messages.ts): localized email copy.

### Backend authentication

- [`backend/src/auth/auth.module.ts`](../backend/src/auth/auth.module.ts): authentication module.
- [`backend/src/auth/auth.controller.ts`](../backend/src/auth/auth.controller.ts): account, profile, OAuth and 2FA routes.
- [`backend/src/auth/auth.service.ts`](../backend/src/auth/auth.service.ts): authentication facade.
- [`backend/src/auth/auth.access.service.ts`](../backend/src/auth/auth.access.service.ts): login, refresh, logout and session access.
- [`backend/src/auth/auth.oauth.service.ts`](../backend/src/auth/auth.oauth.service.ts): OAuth account linking and provider callbacks.
- [`backend/src/auth/auth.profile.service.ts`](../backend/src/auth/auth.profile.service.ts): profile reads and updates.
- [`backend/src/auth/auth.registration.service.ts`](../backend/src/auth/auth.registration.service.ts): registration, verification and password reset.
- [`backend/src/auth/session.service.ts`](../backend/src/auth/session.service.ts): refresh-token and session storage.
- [`backend/src/auth/twofactor.service.ts`](../backend/src/auth/twofactor.service.ts): email 2FA challenges.
- [`backend/src/auth/mail.service.ts`](../backend/src/auth/mail.service.ts): localized email delivery.
- [`backend/src/auth/login-lockout.service.ts`](../backend/src/auth/login-lockout.service.ts): per-account login lockout ladder.
- [`backend/src/auth/jwt.strategy.ts`](../backend/src/auth/jwt.strategy.ts): reads the access token from the cookie.
- [`backend/src/auth/jwt-auth.guard.ts`](../backend/src/auth/jwt-auth.guard.ts): JWT route guard.
- [`backend/src/auth/session-jwt.ts`](../backend/src/auth/session-jwt.ts): access-token signing and verification.
- [`backend/src/auth/oauth.guards.ts`](../backend/src/auth/oauth.guards.ts): per-host OAuth guard selection.
- [`backend/src/auth/google.strategy.ts`](../backend/src/auth/google.strategy.ts): Google OAuth strategy.
- [`backend/src/auth/github.strategy.ts`](../backend/src/auth/github.strategy.ts): GitHub OAuth strategy.
- [`backend/src/auth/fortytwo.strategy.ts`](../backend/src/auth/fortytwo.strategy.ts): 42 OAuth strategy.
- [`backend/src/auth/ngrok_google_strategy.ts`](../backend/src/auth/ngrok_google_strategy.ts): Google OAuth strategy for the tunnel origin.
- [`backend/src/auth/ngrok_github_strategy.ts`](../backend/src/auth/ngrok_github_strategy.ts): GitHub OAuth strategy for the tunnel origin.
- [`backend/src/auth/ngrok_fortytwo_strategy.ts`](../backend/src/auth/ngrok_fortytwo_strategy.ts): 42 OAuth strategy for the tunnel origin.

### Backend users and friends

- [`backend/src/user/user.controller.ts`](../backend/src/user/user.controller.ts): profile, history and avatar routes.
- [`backend/src/user/user.service.ts`](../backend/src/user/user.service.ts): profile and avatar logic.
- [`backend/src/user/user.module.ts`](../backend/src/user/user.module.ts): user module.
- [`backend/src/friends/friends.controller.ts`](../backend/src/friends/friends.controller.ts): friend and invite routes.
- [`backend/src/friends/friends.service.ts`](../backend/src/friends/friends.service.ts): friends facade.
- [`backend/src/friends/friends.requests.service.ts`](../backend/src/friends/friends.requests.service.ts): request, accept, decline and remove flows.
- [`backend/src/friends/friends.invites.service.ts`](../backend/src/friends/friends.invites.service.ts): challenge and room invitations.
- [`backend/src/friends/friends.blocks.service.ts`](../backend/src/friends/friends.blocks.service.ts): block and unblock flows.
- [`backend/src/friends/block-state.service.ts`](../backend/src/friends/block-state.service.ts): read-path pair gate.
- [`backend/src/friends/friendship-events.service.ts`](../backend/src/friends/friendship-events.service.ts): friendship change publication.
- [`backend/src/friends/friends.module.ts`](../backend/src/friends/friends.module.ts): friends module.

### Backend match, stats and progression

- [`backend/src/match/match.controller.ts`](../backend/src/match/match.controller.ts): match and game routes.
- [`backend/src/match/match.service.ts`](../backend/src/match/match.service.ts): match service facade.
- [`backend/src/match/match.creator.service.ts`](../backend/src/match/match.creator.service.ts): room creation and join payloads.
- [`backend/src/match/match.player.service.ts`](../backend/src/match/match.player.service.ts): join, rejoin, invite, ready and exit actions.
- [`backend/src/match/match.query.service.ts`](../backend/src/match/match.query.service.ts): open-room and my-room queries.
- [`backend/src/match/match.postgame.service.ts`](../backend/src/match/match.postgame.service.ts): game completion handling.
- [`backend/src/match/match.abandon.service.ts`](../backend/src/match/match.abandon.service.ts): abandoned-seat handling.
- [`backend/src/match/guest-limit.service.ts`](../backend/src/match/guest-limit.service.ts): guest budgets and counters.
- [`backend/src/match/guest-token.util.ts`](../backend/src/match/guest-token.util.ts): guest token minting and lookup.
- [`backend/src/match/engine-token.util.ts`](../backend/src/match/engine-token.util.ts): match-token signing.
- [`backend/src/match/room-rules.ts`](../backend/src/match/room-rules.ts): room-rule validation and clamping.
- [`backend/src/match/slot-colors.ts`](../backend/src/match/slot-colors.ts): seat colour order.
- [`backend/src/match/match.module.ts`](../backend/src/match/match.module.ts): match module.
- [`backend/src/leaderboard/leaderboard.controller.ts`](../backend/src/leaderboard/leaderboard.controller.ts): leaderboard route.
- [`backend/src/leaderboard/leaderboard.service.ts`](../backend/src/leaderboard/leaderboard.service.ts): ranking queries.
- [`backend/src/leaderboard/leaderboard-redis.service.ts`](../backend/src/leaderboard/leaderboard-redis.service.ts): sorted-set storage and backfill.
- [`backend/src/achievements/achievements.controller.ts`](../backend/src/achievements/achievements.controller.ts): achievement routes.
- [`backend/src/achievements/achievements.service.ts`](../backend/src/achievements/achievements.service.ts): achievement evaluation.
- [`backend/src/achievements/achievements.registry.ts`](../backend/src/achievements/achievements.registry.ts): the 16 achievement definitions.
- [`backend/src/player-stats/stats.controller.ts`](../backend/src/player-stats/stats.controller.ts): lifetime-stats route.
- [`backend/src/player-stats/stats.service.ts`](../backend/src/player-stats/stats.service.ts): stats aggregation.

### Backend presence, notifications and realtime

- [`backend/src/presence/presence.service.ts`](../backend/src/presence/presence.service.ts): presence keys and count cache.
- [`backend/src/presence/presence.constants.ts`](../backend/src/presence/presence.constants.ts): presence TTLs, cadence and channels.
- [`backend/src/notification/notification.controller.ts`](../backend/src/notification/notification.controller.ts): notification read routes.
- [`backend/src/notification/notification.service.ts`](../backend/src/notification/notification.service.ts): bell storage and publication.
- [`backend/src/realtime/realtime.gateway.ts`](../backend/src/realtime/realtime.gateway.ts): session socket gateway.
- [`backend/src/realtime/realtime-broadcaster.service.ts`](../backend/src/realtime/realtime-broadcaster.service.ts): Redis subscription and socket delivery.
- [`backend/src/realtime/realtime.constants.ts`](../backend/src/realtime/realtime.constants.ts): namespace, path, ping cadence, rooms and events.
- [`backend/src/realtime/session-auth.ts`](../backend/src/realtime/session-auth.ts): cookie handshake authentication.
- [`backend/src/chat/chat.service.ts`](../backend/src/chat/chat.service.ts): public chat transcript and fan-out.
- [`backend/src/avatar/avatar-meta.service.ts`](../backend/src/avatar/avatar-meta.service.ts): avatar metadata cache.
- [`backend/src/avatar/avatar-thumbnail.service.ts`](../backend/src/avatar/avatar-thumbnail.service.ts): avatar thumbnails.
- [`backend/src/avatar/image-signature.util.ts`](../backend/src/avatar/image-signature.util.ts): image signature checks.

### Ludo engine

- [`backend/app/ludo-engine/Dockerfile`](../backend/app/ludo-engine/Dockerfile): engine image.
- [`backend/app/ludo-engine/package.json`](../backend/app/ludo-engine/package.json): engine dependencies and scripts.
- [`backend/app/ludo-engine/tsconfig.json`](../backend/app/ludo-engine/tsconfig.json): engine TypeScript configuration.
- [`backend/app/ludo-engine/src/index.ts`](../backend/app/ludo-engine/src/index.ts): engine entry point.
- [`backend/app/ludo-engine/src/socket/server.ts`](../backend/app/ludo-engine/src/socket/server.ts): Socket.IO server, event routing and wake pass.
- [`backend/app/ludo-engine/src/types.ts`](../backend/app/ludo-engine/src/types.ts): game, seat and event types.
- [`backend/app/ludo-engine/src/engine.ts`](../backend/app/ludo-engine/src/engine.ts): game state machine.
- [`backend/app/ludo-engine/src/move-validator.ts`](../backend/app/ludo-engine/src/move-validator.ts): legal moves, captures and win checks.
- [`backend/app/ludo-engine/src/turn.ts`](../backend/app/ludo-engine/src/turn.ts): move outcome and turn advance.
- [`backend/app/ludo-engine/src/board-mapper.ts`](../backend/app/ludo-engine/src/board-mapper.ts): board geometry and safe squares.
- [`backend/app/ludo-engine/src/bot.ts`](../backend/app/ludo-engine/src/bot.ts): heuristic bot AI.
- [`backend/app/ludo-engine/src/lobby.ts`](../backend/app/ludo-engine/src/lobby.ts): lobby colour and ready rules.
- [`backend/app/ludo-engine/src/redis.ts`](../backend/app/ludo-engine/src/redis.ts): Redis game store and guest registry.
- [`backend/app/ludo-engine/src/rng.ts`](../backend/app/ludo-engine/src/rng.ts): seeded random source.
- [`backend/app/ludo-engine/src/game-log.ts`](../backend/app/ludo-engine/src/game-log.ts): game event log.
- [`backend/app/ludo-engine/src/timing.ts`](../backend/app/ludo-engine/src/timing.ts): engine-owned delays.
- [`backend/app/ludo-engine/src/clash.ts`](../backend/app/ludo-engine/src/clash.ts): clash types and rules.
- [`backend/app/ludo-engine/src/clash-engine.ts`](../backend/app/ludo-engine/src/clash-engine.ts): clash timeline and resolution.
- [`backend/app/ludo-engine/src/clash-pace.ts`](../backend/app/ludo-engine/src/clash-pace.ts): clash pacing profiles.
- [`backend/app/ludo-engine/src/game-chat.ts`](../backend/app/ludo-engine/src/game-chat.ts): room chat storage.
- [`backend/app/ludo-engine/src/player-handler/turn.ts`](../backend/app/ludo-engine/src/player-handler/turn.ts): turn and ready handling.
- [`backend/app/ludo-engine/src/player-handler/reconnect.ts`](../backend/app/ludo-engine/src/player-handler/reconnect.ts): reconnect windows.
- [`backend/app/ludo-engine/src/player-handler/departure.ts`](../backend/app/ludo-engine/src/player-handler/departure.ts): departure and room close.
- [`backend/app/ludo-engine/src/socket/socket-handlers.ts`](../backend/app/ludo-engine/src/socket/socket-handlers.ts): client event handlers.
- [`backend/app/ludo-engine/src/socket/join-manager.ts`](../backend/app/ludo-engine/src/socket/join-manager.ts): seat assignment and bot seeding.
- [`backend/app/ludo-engine/src/socket/auth.ts`](../backend/app/ludo-engine/src/socket/auth.ts): JWT and guest handshake rules.
- [`backend/app/ludo-engine/src/socket/allowed-origins.ts`](../backend/app/ludo-engine/src/socket/allowed-origins.ts): CORS origin parsing.
- [`backend/app/ludo-engine/src/socket/room-context.ts`](../backend/app/ludo-engine/src/socket/room-context.ts): in-memory room state.
- [`backend/app/ludo-engine/src/socket/idle-lobby.ts`](../backend/app/ludo-engine/src/socket/idle-lobby.ts): idle-lobby window.
- [`backend/app/ludo-engine/src/socket/bot-scheduler.ts`](../backend/app/ludo-engine/src/socket/bot-scheduler.ts): bot turn timer.
- [`backend/app/ludo-engine/src/socket/post-game.ts`](../backend/app/ludo-engine/src/socket/post-game.ts): post-game flow.
- [`backend/app/ludo-engine/src/socket/result-submitter.ts`](../backend/app/ludo-engine/src/socket/result-submitter.ts): backend result callback.
- [`backend/app/ludo-engine/src/socket/redis-broadcaster.ts`](../backend/app/ludo-engine/src/socket/redis-broadcaster.ts): room broadcasts.
- [`backend/app/ludo-engine/src/socket/event-publisher.ts`](../backend/app/ludo-engine/src/socket/event-publisher.ts): Redis to Socket.IO bridge.
- [`backend/app/ludo-engine/src/socket/event-rate-limiter.ts`](../backend/app/ludo-engine/src/socket/event-rate-limiter.ts): inbound event bucket.
- [`backend/app/ludo-engine/src/socket/handshake-auth.ts`](../backend/app/ludo-engine/src/socket/handshake-auth.ts): handshake authentication.
- [`backend/app/ludo-engine/src/socket/connection-counter.ts`](../backend/app/ludo-engine/src/socket/connection-counter.ts): per-account socket count.
- [`backend/app/ludo-engine/src/socket/room-lifecycle.ts`](../backend/app/ludo-engine/src/socket/room-lifecycle.ts): room lifecycle helpers.
- [`backend/app/ludo-engine/src/socket/room-chat.ts`](../backend/app/ludo-engine/src/socket/room-chat.ts): room chat event handling.
- [`backend/app/ludo-engine/src/socket/abandon-subscriber.ts`](../backend/app/ludo-engine/src/socket/abandon-subscriber.ts): backend abandon events.
- [`backend/app/ludo-engine/src/socket/block-subscriber.ts`](../backend/app/ludo-engine/src/socket/block-subscriber.ts): block-state updates.

### Database images and Prisma

- [`backend/app/postgres_16_db/Dockerfile`](../backend/app/postgres_16_db/Dockerfile): PostgreSQL image.
- [`backend/app/postgres_16_db/postgres_16_db-init.sh`](../backend/app/postgres_16_db/postgres_16_db-init.sh): PostgreSQL init wrapper.
- [`backend/app/redis/Dockerfile`](../backend/app/redis/Dockerfile): Redis image.
- [`backend/app/redis/redis-init.sh`](../backend/app/redis/redis-init.sh): Redis configuration and start.
- [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma): database schema.
- [`backend/prisma/seed.ts`](../backend/prisma/seed.ts): development seed data.
- [`backend/prisma/seed_friends.ts`](../backend/prisma/seed_friends.ts): friendship seed data.
- [`backend/prisma/seed_user_profile.ts`](../backend/prisma/seed_user_profile.ts): profile seed data.
- [`backend/prisma/sync_leaderboard.ts`](../backend/prisma/sync_leaderboard.ts): leaderboard maintenance script.

### Frontend service

- [`frontend/Dockerfile`](../frontend/Dockerfile): SPA build and publish image.
- [`frontend/Dockerfile.dev`](../frontend/Dockerfile.dev): Vite development image.
- [`frontend/package.json`](../frontend/package.json): frontend dependencies and scripts.
- [`frontend/vite.config.ts`](../frontend/vite.config.ts): development proxy and build configuration.
- [`frontend/tsconfig.app.json`](../frontend/tsconfig.app.json): application TypeScript configuration.
- [`frontend/index.html`](../frontend/index.html): SPA entry document.
- [`frontend/publish.sh`](../frontend/publish.sh): build, publish and watch loop.
- [`frontend/dev.sh`](../frontend/dev.sh): shared-copy sync and Vite start.
- [`frontend/src/main.tsx`](../frontend/src/main.tsx): React entry point.
- [`frontend/src/App.tsx`](../frontend/src/App.tsx): root component and auth guard.
- [`frontend/src/router.tsx`](../frontend/src/router.tsx): client-side router.
- [`frontend/src/api.ts`](../frontend/src/api.ts): typed fetch wrapper, refresh and CSRF retry.
- [`frontend/src/socket.ts`](../frontend/src/socket.ts): engine socket connection.
- [`frontend/src/sessionSocket.ts`](../frontend/src/sessionSocket.ts): session socket connection.
- [`frontend/src/store/store.tsx`](../frontend/src/store/store.tsx): global state provider.
- [`frontend/src/store/types.ts`](../frontend/src/store/types.ts): store types.
- [`frontend/src/store/storage.ts`](../frontend/src/store/storage.ts): persisted preferences.
- [`frontend/src/theme.ts`](../frontend/src/theme.ts): theme registry.
- [`frontend/src/i18n.ts`](../frontend/src/i18n.ts): i18n initialization.
- [`frontend/src/locales/en.ts`](../frontend/src/locales/en.ts): English copy.
- [`frontend/src/locales/ms.ts`](../frontend/src/locales/ms.ts): Malay copy.
- [`frontend/src/locales/fr.ts`](../frontend/src/locales/fr.ts): French copy.
- [`frontend/src/pages/Login.tsx`](../frontend/src/pages/Login.tsx): login page.
- [`frontend/src/pages/Signup.tsx`](../frontend/src/pages/Signup.tsx): signup page.
- [`frontend/src/pages/TwoFactor.tsx`](../frontend/src/pages/TwoFactor.tsx): two-factor page.
- [`frontend/src/pages/ForgotPassword.tsx`](../frontend/src/pages/ForgotPassword.tsx): password-reset request page.
- [`frontend/src/pages/ResetPassword.tsx`](../frontend/src/pages/ResetPassword.tsx): password-reset form.
- [`frontend/src/pages/VerifyEmail.tsx`](../frontend/src/pages/VerifyEmail.tsx): email-verification page.
- [`frontend/src/pages/LegalPage.tsx`](../frontend/src/pages/LegalPage.tsx): legal-copy page.
- [`frontend/src/game/reducer.ts`](../frontend/src/game/reducer.ts): game event reducer.
- [`frontend/src/game/types.ts`](../frontend/src/game/types.ts): game view types.
- [`frontend/src/game/timing.ts`](../frontend/src/game/timing.ts): client presentation delays.
- [`frontend/src/game/boardGeometry.ts`](../frontend/src/game/boardGeometry.ts): board layout geometry.
- [`frontend/src/game/pieceGeometry.ts`](../frontend/src/game/pieceGeometry.ts): piece geometry.
- [`frontend/src/game/piecePaint.ts`](../frontend/src/game/piecePaint.ts): canvas piece painter.
- [`frontend/src/components/Board/Board.tsx`](../frontend/src/components/Board/Board.tsx): board component.
- [`frontend/src/components/Die.tsx`](../frontend/src/components/Die.tsx): die component.
- [`frontend/src/components/ChatCard/ChatCard.tsx`](../frontend/src/components/ChatCard/ChatCard.tsx): chat card.
- [`frontend/src/components/NotificationToast/NotificationToast.tsx`](../frontend/src/components/NotificationToast/NotificationToasts.tsx): live notification cards.
- [`frontend/src/hooks/useNotifications.tsx`](../frontend/src/hooks/useNotifications.tsx): notification subscription.
- [`frontend/src/hooks/useFriendships.ts`](../frontend/src/hooks/useFriendships.ts): friendship subscription.
- [`frontend/src/hooks/useChatFeed.ts`](../frontend/src/hooks/useChatFeed.ts): chat feed state.
- [`frontend/src/styles/app.css`](../frontend/src/styles/app.css): application shell rules.
- [`frontend/src/styles/theme-base.css`](../frontend/src/styles/theme-base.css): theme token base.
- [`frontend/src/styles/fonts.css`](../frontend/src/styles/fonts.css): self-hosted font faces.
- [`frontend/src/styles/tw.ts`](../frontend/src/styles/tw.ts): Tailwind class helpers.
- [`frontend/src/utils/botName.ts`](../frontend/src/utils/botName.ts): bot-name formatting.
- [`frontend/src/utils/device.ts`](../frontend/src/utils/device.ts): device and orientation checks.

### Documentation

- [`docs/API-list.md`](API-list.md): HTTP and WebSocket API reference.
- [`docs/Constant-list.md`](Constant-list.md): tunable values and their owners.
- [`docs/Avatar-system.md`](Avatar-system.md): avatar storage, cache and rendering.
- [`docs/Build-and-runtime-scripts.md`](Build-and-runtime-scripts.md): build and runtime scripts.
- [`docs/Guest-mode.md`](Guest-mode.md): anonymous guest flow and budgets.
- [`docs/Ludo_Rules.md`](Ludo_Rules.md): complete Ludo ruleset.
- [`docs/Security_measures.md`](Security_measures.md): security controls and threats.
- [`docs/backend/Backend-app-bootstrap-system.md`](backend/Backend-app-bootstrap-system.md): backend bootstrap and health check.
- [`docs/backend/Backend-auth-module.md`](backend/Backend-auth-module.md): authentication and sessions.
- [`docs/backend/Backend-user-module.md`](backend/Backend-user-module.md): profiles and history.
- [`docs/backend/Backend-friends-module.md`](backend/Backend-friends-module.md): friends and invitations.
- [`docs/backend/Backend-match-module.md`](backend/Backend-match-module.md): matchmaking and game lifecycle.
- [`docs/backend/Backend-leaderboard-module.md`](backend/Backend-leaderboard-module.md): leaderboard rankings.
- [`docs/backend/Backend-achievements-module.md`](backend/Backend-achievements-module.md): achievement evaluation.
- [`docs/backend/Backend-player-stats-module.md`](backend/Backend-player-stats-module.md): lifetime statistics.
- [`docs/backend/Backend-presence-module.md`](backend/Backend-presence-module.md): presence tracking.
- [`docs/backend/Backend-realtime-system.md`](backend/Backend-realtime-system.md): session socket.
- [`docs/backend/Backend-chat-module.md`](backend/Backend-chat-module.md): public lobby chat.
- [`docs/backend/Backend-common-system.md`](backend/Backend-common-system.md): shared backend helpers.
- [`docs/backend/Backend-notification-module.md`](backend/Backend-notification-module.md): notification bell.
- [`docs/backend/Backend-database-schema-system.md`](backend/Backend-database-schema-system.md): database schema.
- [`docs/backend/Backend-seeding-system(Dev).md`](<backend/Backend-seeding-system(Dev).md>): development seed data.
- [`docs/frontend/Frontend-app-bootstrap-system.md`](frontend/Frontend-app-bootstrap-system.md): frontend bootstrap and routes.
- [`docs/frontend/Frontend-router-system.md`](frontend/Frontend-router-system.md): client router.
- [`docs/frontend/Frontend-store-system.md`](frontend/Frontend-store-system.md): global state.
- [`docs/frontend/Frontend-auth-pages-module.md`](frontend/Frontend-auth-pages-module.md): login and signup pages.
- [`docs/frontend/Frontend-auth-extras-module.md`](frontend/Frontend-auth-extras-module.md): 2FA and password pages.
- [`docs/frontend/Frontend-home-module.md`](frontend/Frontend-home-module.md): home page.
- [`docs/frontend/Frontend-lobby-module.md`](frontend/Frontend-lobby-module.md): lobby page.
- [`docs/frontend/Frontend-game-module.md`](frontend/Frontend-game-module.md): game page.
- [`docs/frontend/Frontend-results-module.md`](frontend/Frontend-results-module.md): results card.
- [`docs/frontend/Frontend-friends-module.md`](frontend/Frontend-friends-module.md): friends page.
- [`docs/frontend/Frontend-leaderboard-module.md`](frontend/Frontend-leaderboard-module.md): leaderboard page.
- [`docs/frontend/Frontend-settings-module.md`](frontend/Frontend-settings-module.md): settings page.
- [`docs/frontend/Frontend-profile-module.md`](frontend/Frontend-profile-module.md): profile page.
- [`docs/frontend/Frontend-components-system.md`](frontend/Frontend-components-system.md): shared components.
- [`docs/frontend/Frontend-styles-system.md`](frontend/Frontend-styles-system.md): styles and theme tokens.
- [`docs/frontend/Frontend-i18n-utilities-system.md`](frontend/Frontend-i18n-utilities-system.md): i18n, audio and utilities.
- [`docs/ludo-engine/Ludo-engine-core-system.md`](ludo-engine/Ludo-engine-core-system.md): engine state machine.
- [`docs/ludo-engine/Ludo-engine-clash-module.md`](ludo-engine/Ludo-engine-clash-module.md): clash timing and resolution.
- [`docs/ludo-engine/Ludo-engine-player-handler-module.md`](ludo-engine/Ludo-engine-player-handler-module.md): turns, reconnect and departure.
- [`docs/ludo-engine/Ludo-engine-bot-module.md`](ludo-engine/Ludo-engine-bot-module.md): bot decisions.
- [`docs/ludo-engine/Ludo-engine-lobby-module.md`](ludo-engine/Ludo-engine-lobby-module.md): lobby rules.
- [`docs/ludo-engine/Ludo-engine-socket-system.md`](ludo-engine/Ludo-engine-socket-system.md): socket protocol.
- [`docs/ludo-engine/Ludo-engine-redis-system.md`](ludo-engine/Ludo-engine-redis-system.md): Redis persistence and Pub/Sub.
- [`docs/deploy/Nginx.md`](deploy/Nginx.md): nginx deployment.
- [`docs/deploy/Lan.md`](deploy/Lan.md): LAN deployment.
- [`docs/deploy/Tunnel.md`](deploy/Tunnel.md): ngrok tunnel deployment.
- [`docs/images/Logo-master.png`](images/Logo-master.png): full-resolution logo.
- [`docs/images/Schema_Team-Submit.png`](images/Schema_Team-Submit.png): database schema image.
