# ft_transcendence

_This project has been created as part of the 42 curriculum by bleow, liyu-her, hang, jow._

## Table of Contents

- [Description](#description)
  - [Key features](#key-features)
- [Instructions](#instructions)
  - [Prerequisites](#prerequisites)
  - [Running](#running)
  - [Development mode (hot reload)](#development-mode-hot-reload)
  - [Commands](#commands)
  - [Access](#access)
  - [Security](#security)
  - [Configuration (.env)](#configuration-env)
- [Team Information](#team-information)
- [Project Management](#project-management)
- [Technical Stack](#technical-stack)
  - [Frontend](#frontend)
  - [Backend](#backend)
  - [Data](#data)
  - [Justification for major technical choices](#justification-for-major-technical-choices)
- [Database Schema](#database-schema)
- [Modules](#modules)
  - [Major modules](#major-modules)
  - [Minor modules](#minor-modules)
  - [Points calculation](#points-calculation)
- [Individual Contributions](#individual-contributions)
- [Resources](#resources)
  - [Documentation](#documentation)
  - [Linting and Formatting](#linting-and-formatting)
  - [Testing](#testing)
  - [Assorted References](#assorted-references)
  - [Use of AI](#use-of-ai)
- [Known Limitations](#known-limitations)
- [License](#license)
- [File structure](#file-structure)

## Description

A browser-based multiplayer Ludo platform. Players register or sign in through an external
provider, join a lobby, and play server-authoritative matches against remote opponents, a
local hotseat partner, or an AI. A guest can also drop straight into a player-versus-environment (PvE) game from the
login screen with no account, in which case the game runs on the server but the result is
not saved. Results for signed-in players feed a persistent profile, a leaderboard, and an
achievement system, and the whole interface is available in multiple languages.

### Key features

- **Server-authoritative Ludo**: dice rolls, turn order, captures, safe squares and home
  entry are all resolved on the server; the client renders, it does not decide
- **Match formats**: Hotseat mode, vs Bot/AI (PvE) mode, vs Multiplayer (player-versus-player, PvP) mode
- **Guest play**: a "Play as guest" button on the login screen opens a stripped PvE setup
  (bots and room rules, nothing else) and a server-hosted room with no account, no session
  and no saved result
- **Clash mode (quick-time event, QTE)**: with the rule on, an attack is not decided on the board: the
  defender and the attacker race to press their key repeatedly, and the loser returns to the Starting
  Area (even the attacker). Played with a keyboard or, on a tablet, by tapping the circle holding your
  key: same server timeline either way, and landscape only on touch
- **Room rules**: the host sets clash mode and its optional letter shifts, no safe zones
  (hardcore), free exit (any roll leaves the Starting Area), and game animations. Wall
  Breaker tokens are part of Clash Mode. A standard room has clash off, free exit off,
  safe zones on, and animations on
- **Real-time play**: WebSocket transport with live board updates, presence, and reconnect
- **User management**: profiles, avatars, friends, live online status
- **Authentication**: local accounts, OAuth 2.0 sign-in (Google, GitHub, 42), email verification, and two-factor authentication (2FA, email code)
- **Progression**: match history, statistics, leaderboard, and achievements
- **Multilingual user interface (UI)**: English, Malay, and French, including error messages and notices that are translated into the selected language
- **Retro arcade shell**: synthwave cathode-ray tube (CRT) styling and Web-Audio UI sounds, an in-app
  notification log, and keyboard or touch play with tablet landscape guidance

## Instructions

### Prerequisites

- **Docker** and **Docker Compose** (the only runtime requirement).
- **make** (to use the provided build commands).
- A `.env` file at the repo root (see [Configuration (.env)](#configuration-env) below). The stack refuses to start if required values are missing.
- OAuth client IDs and secrets for Google, GitHub, and 42, plus the six ngrok tunnel values. The providers themselves are not needed to sign up or log in locally, but every one of these keys is validated by `make env` and read at backend boot, so the stack does not start without them. See [Configuration (.env)](#configuration-env).
- Free host ports: `8443` (HTTPS, published on every interface) and `8444` (loopback-only, where the ngrok agent reaches nginx in tunnel mode). `make dev` additionally uses `8080`.

### Running

```bash
git clone https://github.com/IrmaJoKerr/ft_transcendence-ludo.git
cd ft_transcendence-ludo
make
```

`make` builds the images and starts the stack (the `make env` step it runs first validates the `.env` values). Then open https://localhost:8443 in your browser: accept the self-signed certificate warning on first visit.

### Development mode (hot reload)

```bash
make dev
# App:   http://localhost:8080   (Vite dev server, auto-reloads on save)
# Prod:  https://localhost:8443  (still running alongside, via nginx)
```

### Commands

| Command                           | Effect                                                   |
| --------------------------------- | -------------------------------------------------------- |
| `make env`                        | Validate required `.env` values                          |
| `make` or `make all`              | Build images and start the stack                         |
| `make build`                      | Build images only (runs `make env` first)                |
| `make start`                      | Start the stack (detached)                               |
| `make dev`                        | Vite hot-module replacement (HMR) dev + production single-page application (SPA) (`compose watch`). ⚠️ Running `make dev` will stop any running prod containers. |
| `make stop` / `make down`         | Stop services / remove containers                        |
| `make logs`                       | Tail service logs                                        |
| `make clean` / `make prune`       | Remove all Docker data / `docker system prune`           |
| `make fclean` / `make re`         | `prune` + `clean` / full rebuild from scratch            |
| `make ngrok-auth`                 | One-time: register `NGROK_AUTHTOKEN` with the ngrok CLI  |
| `make tunnel` / `make tunnel-url` | Start the ngrok tunnel / print its public URL            |
| `make dev-tunnel`                 | Open `make dev` + `make tunnel` in two tabs (macOS only) |
| `make stop-tunnel`                | Kill ngrok and stop the dev containers                   |
| `make lan`                        | local area network (LAN) mode: start the stack and print your LAN URL         |
| `make tunnel_up`                  | One-shot: build + start + open the tunnel                |

### Access

| URL                       | What it is                                                      | Profile | Exposure                                                                                                                    |
| ------------------------- | --------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------- |
| `https://localhost:8443`  | The app (via nginx)                                             | default | Public entry: TLS 1.2/1.3, security headers/CSP, nginx rate limits, proxies to JWT-guarded backend & token-verified engine |
| `http://localhost:8080`   | Vite dev server with hot reload                                 | dev     | Dev only: no TLS; keep off untrusted/shared hosts                                                                          |
| `http://localhost:3000`   | Backend API (direct, host-only)                                 | default | Loopback-only publish; JWT/2FA/bcrypt, throttling, no CORS headers (same-origin via nginx only)                             |
| `http://localhost:5555`   | Prisma Studio (database browser)                                | default | Loopback-only publish; no app-level auth: interactive host use only                                                        |
| `wss://<host>/socket.io/` | Game engine connection (same-origin through nginx / Vite proxy) | default | Same-origin `wss` only; engine verifies the Socket.IO handshake JWT before joining rooms                                    |
| `https://derived-sassy-amniotic.ngrok-free.dev` | Ngrok tunnel (online multiplayer) | tunnel | Public entry exposed via ngrok → the dedicated loopback `:444` listener (host `127.0.0.1:8444`), which resolves the real client IP from `X-Forwarded-For`; same TLS/security/routing as `localhost:8443`. Fixed URL provided by ngrok |

### Security

What the app implements to protect itself, and which threat each measure addresses, is
documented in [`docs/Security_measures.md`](docs/Security_measures.md).

### Configuration (.env)

All config lives in the root `.env` (`KEY=VALUE` per line), loaded into containers via compose's `env_file:`. It is gitignored and shared between the team only (via Discord): `.env.example` is a template we used. `make` validates it and **fails early** if `.env` is missing or any required field is empty. OAuth credentials are added manually from the provider consoles (Google, GitHub, 42).

`make env` runs before every `make build` / `make all` and requires every key in `.env.example` to be non-empty, with one exception: `LAN_IP` (written automatically with this machine's current address). `SMTP_CREDENTIALS` is required too: the backend only logs verification emails when it is absent, but an empty value means the `.env` was copied incompletely. The ngrok tunnel keys are part of that check, and the backend also reads `NGROK_FRONTEND_URL` plus the three `NGROK_*_CALLBACK_URL` values at boot, so they cannot be left empty even if no tunnel is ever started.

Two keys name host ports the stack publishes:

| Key | Default | Port it opens |
| --- | --- | --- |
| `HTTPS_PORT` | `8443` | nginx's direct TLS listener, published on every interface (`8443 → 443` in `compose.yaml`) and printed by `make all` / `make lan` |
| `NGROK_PORT` | `8444` | nginx's tunnel listener, published loopback-only (`127.0.0.1:8444 → 444` in `compose.yaml`), which `make tunnel` points the ngrok agent at |

Both publishes are hardcoded in `compose.yaml` and belong to no compose profile, so `8444` is bound in every mode, tunnel running or not, and the stack will not start if either port is already taken. Changing the two keys in `.env` moves the address host scripts use (`make tunnel`, the printed LAN URL), not the publish itself. While a tunnel runs, the ngrok agent also binds `127.0.0.1:4040` for its own local API, which is where `make tunnel-url` reads the public URL from.

## Team Information

| Login      | Role(s)                                   | Responsibilities                                                                                                                                                                                 |
| ---------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `liyu-her` |  Developer | Planning sessions, progress and deadline tracking, risk and blocker management, backlog and feature priorities, validating completed work, stakeholder communication: plus feature development. |
| `bleow`    | Product Owner, Project Manager, Tech Lead, Developer                      | Technical architecture, product vision, documentation, stack decisions, code quality and review of critical changes: plus feature development                                                   |
| `hang`     | Developer                                 | Feature implementation, code review, testing, documentation                                                                                                                                      |
| `jow`      | Project Manager, Developer                | Planning sessions, progress and deadline tracking, risk and blocker management: plus feature development                                                                                        |

## Project Management

- **Tools**: Discord and Lark for coordination and task tracking
- **Communication**: Discord for day-to-day, plus in-person working sessions on campus

## Technical Stack

### Frontend

| Technology            | Purpose                                   |
| --------------------- | ----------------------------------------- |
| React 19 + TypeScript | Component model, routing, client state    |
| Vite                  | Build tooling and dev server (hot reload) |
| Tailwind CSS          | Styling                                   |
| i18next               | Localization (English, Malay, French)     |
| Socket.IO client      | Real-time transport                       |

### Backend

| Technology                                 | Purpose                                                    |
| ------------------------------------------ | ---------------------------------------------------------- |
| NestJS                                     | HTTP API, dependency injection, module structure           |
| Socket.IO                                  | WebSocket gateway and room fan-out                         |
| Passport + JWT (httpOnly cookies) + bcrypt | OAuth 2.0 (Google, GitHub, 42), sessions, password hashing |
| Prisma                                     | ORM, schema and generated client                           |
| nginx                                      | Reverse proxy and TLS termination                          |
| Docker Compose                             | One-command reproducible stack, service isolation          |

### Data

| Technology | Purpose                                                                  |
| ---------- | ------------------------------------------------------------------------ |
| PostgreSQL | Durable data: users, friendships, match history, achievements           |
| Redis      | Live game state: board, dice, turn pointer, matchmaking queue, presence |

### Justification for major technical choices

**Why React + NestJS + PostgreSQL.** The stack the team is most comfortable with, and
explicitly allowed by the subject (unlike Django or Spring), so the team could move fast
and defend every choice in review.

**Why Redis alongside it.** A running match is high-frequency, short-lived state: board position, current dice value, whose turn it is, who is queued for matchmaking. Writing that to Postgres on every move would put transactional write load on the database for data that becomes worthless when the game ends. Redis holds it in memory; only the durable outcome (result, opponents, duration and rating delta) is written to Postgres. Redis Pub/Sub also carries the engine's broadcasts and the notifications between processes, so a socket held by one process still reaches clients served elsewhere.

**Why a server-authoritative game loop.** The client never decides a dice value or validates
a move. Every action is a request the server accepts or rejects against its own copy of the
board, so there is reduced chance of hacking or cheating.

**Why Socket.IO over plain WebSockets.** It provides automatic reconnection, rooms, and
broadcasting out of the box, which the live board, presence, and reconnect flows build on.

**Why one WebSocket and no heartbeats.** Every server push rides the session socket: presence, the lobby and rejoin banner, friend lists and notifications. Socket.IO's own ping and pong keep the connection alive in both directions, so no screen sends a heartbeat request and no HTTP response stays open. That ping also keeps an ngrok tunnel open, because ngrok closes a tunnel that carries no traffic. The socket reconnects itself and the unread list is re-sent on every connect. The bell is not a table: it is a 14-day, 150-entry Redis structure, read once and then deleted.

**Why Passport + JWT in httpOnly cookies + bcrypt.** Passport handles OAuth 2.0 callbacks
for Google, GitHub, and 42: a well-known library, no custom flow. Sessions use a
short-lived JWT (15 minutes) in an httpOnly cookie, so page scripts cannot read it and XSS
cannot steal it. Refresh tokens (7 days) are stored hashed in Redis and rotated on every use. A leaked token stops working once reused, and can be revoked on logout. Passwords are
hashed with bcrypt, so a database leak does not expose usable credentials.

**Why Prisma.** Prisma keeps the database schema in one place and generates a type-safe
client from it, so queries are checked at compile time and no SQL is written by hand. The
schema is applied with `prisma db push` on every boot, so a fresh database is built from
`schema.prisma` consistently on any machine.

## Database Schema

![Database schema](docs/images/Schema_Team-Submit.png)

## Modules

### Major modules

| #   | Module                             | Owner      | How it was implemented                                                                                                                      |
| --- | ---------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Framework for frontend and backend | `liyu-her` | React on the client, NestJS on the server: framework routing, state and dependency injection rather than developing functions from scratch |
| 2   | Real-time features                 | `bleow`    | Socket.IO gateway with a Redis Pub/Sub bridge for cross-process broadcast; live board updates, presence, and reconnect                      |
| 3   | Standard user management           | `hang`     | Profiles, avatar upload, friend requests, live online status                                                                                |
| 4   | AI opponent                        | `bleow`    | Heuristic move selection: no external model, no black-box library                                                                          |
| 5   | Web-based game                     | `bleow`    | Server-authoritative Ludo: dice RNG, turn order, captures, safe squares and exact-count home entry all resolved server-side                 |
| 6   | Remote players                     | `liyu-her` | Two players on separate machines over the network, with reconnect inside a grace window                                                     |
| 7   | Multiplayer, more than two players | `bleow`    | Four concurrent seats with server-enforced turn order and seat identity derived from the session                                            |

### Minor modules

| #   | Module                            | Owner      | How it was implemented                                                 |
| --- | --------------------------------- | ---------- | ---------------------------------------------------------------------- |
| 1   | ORM                               | `jow`      | Prisma: schema, relations and a generated type-safe client             |
| 2   | Multiple languages                | `liyu-her` | Session-based language switching across English, Malay and French      |
| 3   | Game statistics and match history | `bleow`    | Wins, losses, rating and leaderboard, reconciled against match records |
| 4   | Remote authentication             | `jow`      | OAuth 2.0 sign-in via Google, GitHub, and 42 Intra                     |
| 5   | Two-factor authentication         | `jow`      | Email code verification                                                |
| 6   | Gamification                      | `bleow`    | Achievements, badges and leaderboards                                  |
| 7   | User activity analytics           | `liyu-her` | Player insights on the Home page: stats, rank, friends, notifications |
| 8   | Notification system               | `hang`     | Notifications on create, update and delete actions                     |
| 9   | Custom minor module               | `jow`      | Ngrok tunneling for exposing the local stack for remote testing        |

### Points calculation

| Module type   | Count | Points each | Total  |
| ------------- | ----- | ----------- | ------ |
| Major modules | 7     | 2           | 14     |
| Minor modules | 9     | 1           | 9      |
| **Total**     |       |             | **23** |

## Individual Contributions

### `liyu-her`

- **Built:** Frontend/backend framework setup (React + NestJS); remote players module (cross-machine play with reconnect); multiple languages module (session-based language switching across English, Malay and French); frontend design and the revamp to frontend v2; user activity analytics (player insights on the Home page);
- **Challenges:** As team lead, the main challenge was team management: balancing everyone's workload and morale while making sure each member could still learn from the project rather than only clearing tickets. Extracting all user-facing text and data out of the frontend so it could be translated, without breaking the pages being redesigned at the same time

### `bleow`

- **Built:** Real-time features (Socket.IO gateway with a Redis Pub/Sub bridge for cross-process broadcast, live board updates, presence, reconnect); AI opponent (heuristic move selection, no external model); web-based game (server-authoritative Ludo: dice RNG, turn order, captures, safe squares, exact-count home entry); game statistics and match history (wins/losses, rating, leaderboard); gamification (achievements, badges, leaderboards); multiplayer module (four-seat, server-enforced turn order);
- **Challenges:** Debugging and smoothly integrating backend with frontend. Learning new web development languages in a short period of time since no prior background (Typescript and basic CSS). Timely and clear communication with team.

### `hang`

- **Built:** Standard user management module (profiles, avatar upload, friend requests, live online status); notification system module (real-time notifications on create, update and delete actions); frontend implementation
- **Challenges:** Balancing deadlines against wanting the frontend to be pixel-perfect

### `jow`

- **Built:** ORM setup (Prisma: schema, relations and a generated type-safe client); remote authentication module (OAuth 2.0 sign-in via Google, GitHub, and 42 Intra); two-factor authentication module (email code verification); Ngrok tunneling for exposing the local stack, including a new auth setup to secure the tunnel.
- **Challenges:** Day-to-day database management and debugging OAuth provider integrations: tedious but constant work

## Resources

### Documentation

All project documentation lives under `docs/`, grouped by category. Each file is listed with the responsibility it covers.

#### Overview

| Document                                               | Responsibility                                                                                                       |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| [docs/Architecture.md](docs/Architecture.md)           | System topology, services, request paths, data layer, security & threat model, secrets, make targets, file structure |
| [docs/API-list.md](docs/API-list.md)                   | Complete HTTP + WebSocket API reference                                                                              |
| [docs/Constant-list.md](docs/Constant-list.md)         | Every tunable in the app: its value, the file that owns it, and the mirror it must agree with                        |
| [docs/Avatar-system.md](docs/Avatar-system.md)         | Avatar storage, Redis metadata, caching and freshness, seat rendering                                                |
| [docs/Guest-mode.md](docs/Guest-mode.md)               | Anonymous PvE door: opaque token registry, per-address budgets, settlement, frontend flow                            |
| [docs/Security_measures.md](docs/Security_measures.md) | What the app implements to protect itself, layer by layer, and the threat each measure addresses                     |

#### Deployment

| Document                                       | Responsibility                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [docs/deploy/Nginx.md](docs/deploy/Nginx.md)   | How nginx fronts every mode (local, LAN, tunnel) without the frontend or backend knowing which one is active |
| [docs/deploy/Lan.md](docs/deploy/Lan.md)       | LAN mode: reach the app from another device on the same WiFi                                                |
| [docs/deploy/Tunnel.md](docs/deploy/Tunnel.md) | Reaching the app from the internet via an ngrok tunnel                                                       |
| [docs/Build-and-runtime-scripts.md](docs/Build-and-runtime-scripts.md) | Makefile, Compose, Dockerfiles, entrypoints and build/run scripts that start the stack                  |

#### Backend (NestJS API)

| Document                                                                                         | Responsibility                                               |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| [docs/backend/Backend-app-bootstrap-system.md](docs/backend/Backend-app-bootstrap-system.md)     | App bootstrap, module wiring, secrets, health check          |
| [docs/backend/Backend-auth-module.md](docs/backend/Backend-auth-module.md)                       | Registration, login, OAuth, 2FA, sessions, password reset    |
| [docs/backend/Backend-user-module.md](docs/backend/Backend-user-module.md)                       | Public profiles, game history, avatars                       |
| [docs/backend/Backend-friends-module.md](docs/backend/Backend-friends-module.md)                 | Friend requests, accept/decline, block/unblock, game invites |
| [docs/backend/Backend-match-module.md](docs/backend/Backend-match-module.md)                     | Matchmaking (PvP/PvE/hotseat) and game lifecycle             |
| [docs/backend/Backend-leaderboard-module.md](docs/backend/Backend-leaderboard-module.md)         | Rankings with Redis cache + PostgreSQL fallback              |
| [docs/backend/Backend-achievements-module.md](docs/backend/Backend-achievements-module.md)       | 16 achievement badges and their evaluation                   |
| [docs/backend/Backend-player-stats-module.md](docs/backend/Backend-player-stats-module.md)       | Per-player lifetime statistics                               |
| [docs/backend/Backend-presence-module.md](docs/backend/Backend-presence-module.md)               | Online / in-game / offline presence tracking                 |
| [docs/backend/Backend-realtime-system.md](docs/backend/Backend-realtime-system.md)               | Authenticated session socket: presence, rooms, friends, chat, notifications |
| [docs/backend/Backend-chat-module.md](docs/backend/Backend-chat-module.md)                       | Public lobby chat: Redis transcript, fan-out and block filtering |
| [docs/backend/Backend-common-system.md](docs/backend/Backend-common-system.md)                   | Shared origin/CSRF gates, Redis lifecycle, throttles, channels and scoring |
| [docs/backend/Backend-notification-module.md](docs/backend/Backend-notification-module.md)       | Real-time notifications (session socket + Redis pub/sub)     |
| [docs/backend/Backend-database-schema-system.md](docs/backend/Backend-database-schema-system.md) | PostgreSQL schema: models, enums, relationships, indexes    |
| [docs/backend/Backend-seeding-system(Dev).md](<docs/backend/Backend-seeding-system(Dev).md>)     | Development/test seed data                                   |

#### Frontend (React SPA)

| Document                                                                                         | Responsibility                                             |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| [docs/frontend/Frontend-app-bootstrap-system.md](docs/frontend/Frontend-app-bootstrap-system.md) | App bootstrap, route maps, auth guard                      |
| [docs/frontend/Frontend-router-system.md](docs/frontend/Frontend-router-system.md)               | Custom client-side router                                  |
| [docs/frontend/Frontend-store-system.md](docs/frontend/Frontend-store-system.md)                 | Global state (auth, game setup, settings, real-time match) |
| [docs/frontend/Frontend-auth-pages-module.md](docs/frontend/Frontend-auth-pages-module.md)       | Login and signup pages                                     |
| [docs/frontend/Frontend-auth-extras-module.md](docs/frontend/Frontend-auth-extras-module.md)     | 2FA, forgot/reset password, verify-email pages             |
| [docs/frontend/Frontend-home-module.md](docs/frontend/Frontend-home-module.md)                   | Home page: stats, rank, friends, notifications            |
| [docs/frontend/Frontend-lobby-module.md](docs/frontend/Frontend-lobby-module.md)                 | Game lobby: mode/seat setup, match creation               |
| [docs/frontend/Frontend-game-module.md](docs/frontend/Frontend-game-module.md)                   | Real-time gameplay page (Socket.IO)                        |
| [docs/frontend/Frontend-results-module.md](docs/frontend/Frontend-results-module.md)             | Post-game results card                                     |
| [docs/frontend/Frontend-friends-module.md](docs/frontend/Frontend-friends-module.md)             | Friends page: list, requests, blocked, invites            |
| [docs/frontend/Frontend-leaderboard-module.md](docs/frontend/Frontend-leaderboard-module.md)     | Leaderboard page                                           |
| [docs/frontend/Frontend-settings-module.md](docs/frontend/Frontend-settings-module.md)           | Settings (language, 2FA, game preferences)                 |
| [docs/frontend/Frontend-profile-module.md](docs/frontend/Frontend-profile-module.md)             | Profile page: stats, history, friends                     |
| [docs/frontend/Frontend-components-system.md](docs/frontend/Frontend-components-system.md)       | Shared UI components                                       |
| [docs/frontend/Frontend-styles-system.md](docs/frontend/Frontend-styles-system.md)               | Stylesheets, theme tokens and the cityscape background     |
| [docs/frontend/Frontend-i18n-utilities-system.md](docs/frontend/Frontend-i18n-utilities-system.md) | i18n/translations, audio, bot names, legal pages          |

#### Ludo Engine (real-time game engine)

| Document                                                                                       | Responsibility                                     |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| [docs/ludo-engine/Ludo-engine-core-system.md](docs/ludo-engine/Ludo-engine-core-system.md)     | Game state machine, turn logic, win conditions     |
| [docs/ludo-engine/Ludo-engine-clash-module.md](docs/ludo-engine/Ludo-engine-clash-module.md)   | Clash QTE: timeline, presses, chains and bot pacing |
| [docs/ludo-engine/Ludo-engine-player-handler-module.md](docs/ludo-engine/Ludo-engine-player-handler-module.md) | Turns, ready gate, reconnect windows, departure and quorum |
| [docs/ludo-engine/Ludo-engine-bot-module.md](docs/ludo-engine/Ludo-engine-bot-module.md)       | Bot AI decision logic                              |
| [docs/ludo-engine/Ludo-engine-lobby-module.md](docs/ludo-engine/Ludo-engine-lobby-module.md)   | Lobby management: colors, ready check, game start |
| [docs/ludo-engine/Ludo-engine-socket-system.md](docs/ludo-engine/Ludo-engine-socket-system.md) | Socket.IO connection and event protocol            |
| [docs/ludo-engine/Ludo-engine-redis-system.md](docs/ludo-engine/Ludo-engine-redis-system.md)   | Redis persistence + pub/sub                        |

### Linting and Formatting

The frontend uses **oxlint** with `frontend/.oxlintrc.json`. The config enables the React, TypeScript and Oxc plugins, makes `react/rules-of-hooks` an error and `react/only-export-components` a warning. Run it from `frontend/` with `npm run lint`. The backend and engine have no separate linter; their TypeScript build is the check: `npm run build` in `backend/` and in `backend/app/ludo-engine/`.

**Prettier 3** formats the code from the root `.prettierrc`, with `prettier-plugin-tailwindcss` for class sorting. The main settings are a 100-character print width, two-space indentation, single quotes, trailing commas and LF line endings.

### Testing

Automated checks cover the TypeScript builds and focused engine and frontend scripted checks. No end-to-end suite is committed. Manual checks cover the browser flows that depend on a live stack, including login, matchmaking, a full game, reconnect and the guest path.

### Assorted References

- Ludo rules: [docs/Ludo_Rules.md](docs/Ludo_Rules.md): the full ruleset the engine enforces (57-step piece journey, star squares, blockades, captures, exact-count home entry, Clash Mode, and room mutations)
- Ludo background: [Wikipedia: Ludo](https://en.wikipedia.org/wiki/Ludo)
- File signatures: [Wikipedia: List of file signatures](https://en.wikipedia.org/wiki/List_of_file_signatures): the magic-byte values used for checking uploaded avatar images
- React: [react.dev](https://react.dev)
- TypeScript: [typescriptlang.org/docs](https://www.typescriptlang.org/docs/handbook/intro.html)
- Tailwind CSS: [tailwindcss.com/docs](https://tailwindcss.com/docs/installation/using-vite)
- NestJS: [docs.nestjs.com](https://docs.nestjs.com)
- Socket.IO: [socket.io/docs](https://socket.io/docs)
- Prisma: [prisma.io/docs](https://www.prisma.io/docs)
- Docker Compose: [docs.docker.com/compose](https://docs.docker.com/compose)

### Use of AI

The team used **Claude** and **ChatGPT** during development, in the following areas:

- **Test planning**: deriving an evaluation test plan from the module list, then structuring
  it into per-module test cases and tracking execution against it.
- **Debugging**: narrowing down defects.
- **UI and styling**.
- **Documentation generation**: drafting, structuring, and refining project documentation, including
  the architecture overview, API reference, and the per-module docs under `docs/`.

No AI tool generated a complete module or feature end to end; all generated
material was reviewed and adapted by the team member responsible for that area.

## Known Limitations

- The self-signed certificate triggers a browser warning on first visit (expected for localhost).
- Ngrok's free tier shows an intermediate page for new visitors similar to the issue with localhost.
- Clash mode is keyboard-driven on desktop; touch devices use the on-screen tap pad and must be
  held in landscape. Phones and portrait tablets are out of scope.
- Hotseat matches are not recorded: the result is never posted to the backend, so they add no
  history, counters, or leaderboard rows.
- Guest games are not recorded either: an ephemeral room, a server-issued opaque token and
  no account, so nothing is recorded. They are bounded per client address (a mint budget that
  prices aborts, and a three-room concurrency cap) and by a global live-room ceiling, so a shared
  campus or mobile NAT can reach the per-address cap sooner than a single player would.
- The ludo-engine is a single instance: live rooms and socket fan-out are in-process, so scaling
  out needs a shared adapter.

## License

This project is distributed under the **GPL-3.0** license: see [LICENSE](LICENSE) in the repository root.

## File structure

The full directory and file structure is documented in [docs/Architecture.md](docs/Architecture.md).
