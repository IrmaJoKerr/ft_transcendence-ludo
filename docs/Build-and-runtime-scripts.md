# Build and Runtime Scripts

This document covers the scripts and image definitions that build the app, start a container, or prepare a runtime dependency. Maintenance-only scripts are listed separately so they are not mistaken for part of the boot path.

## Table of Contents

1. [Overview](#overview)
2. [Build and Run Inventory](#build-and-run-inventory)
3. [Boot Sequence](#boot-sequence)
4. [Build Sequence](#build-sequence)
5. [Development Sequence](#development-sequence)
6. [Shared Constants Sync](#shared-constants-sync)
7. [Maintenance Scripts](#maintenance-scripts)
8. [Verification](#verification)

## Overview

The stack is built and started by `make` → `docker compose`. The scripts below are
the only ones on that path. Everything else under `backend/prisma/` is development
seeding (documented in
[Backend-seeding-system(Dev).md](<backend/Backend-seeding-system(Dev).md>)) and is not
run by a normal boot.

## Build and Run Inventory

| File | Invoked by | Role |
|------|------------|------|
| [`Makefile`](../Makefile) | developer | Validates `.env`, regenerates shared constants, builds/starts/stops the Compose stack, runs LAN/tunnel modes and clean targets. |
| [`compose.yaml`](../compose.yaml) | `make` | Defines the eight services, the `shared` build context, volumes, health checks and the `frontend-dev` profile. |
| [`backend/Dockerfile`](../backend/Dockerfile) | Compose `backend`, `studio` | Multi-stage NestJS build: installs dependencies, copies `common/src` from the `shared` context, generates Prisma, builds `dist/`, then runs the production image. |
| [`backend/app/ludo-engine/Dockerfile`](../backend/app/ludo-engine/Dockerfile) | Compose `ludo-engine` | Multi-stage engine build; copies `scripts/` and `src/`, syncs shared constants, builds `dist/`, runs `npm start`. |
| [`frontend/Dockerfile`](../frontend/Dockerfile) | Compose `frontend` | Node image with `inotify-tools`; runs `publish.sh` as a long-lived build/watch job. |
| [`frontend/Dockerfile.dev`](../frontend/Dockerfile.dev) | Compose `frontend-dev` (profile `dev`) | Dev-only Node image; installs dependencies and runs `dev.sh` (Vite HMR on 8080). |
| [`nginx/Dockerfile`](../nginx/Dockerfile) | Compose `nginx` | Debian + nginx-extras image; copies the config, generates the self-signed certificate and runs `nginx.sh`. |
| [`backend/app/postgres_16_db/Dockerfile`](../backend/app/postgres_16_db/Dockerfile) | Compose `db` | Wraps `postgres:16-alpine` with the init script. |
| [`backend/app/redis/Dockerfile`](../backend/app/redis/Dockerfile) | Compose `redis` | Wraps `redis:7-alpine` with the init script. |
| [`backend/docker-entrypoint.sh`](../backend/docker-entrypoint.sh) | backend container | Validates required env vars, runs `prisma db push` without `--accept-data-loss`, then `exec`s the app command. |
| [`nginx/nginx.sh`](../nginx/nginx.sh) | nginx container | Waits up to 30 s for `backend:3000/health`, then `exec nginx -g "daemon off;"` (nginx still starts if the backend is late). |
| [`backend/app/postgres_16_db/postgres_16_db-init.sh`](../backend/app/postgres_16_db/postgres_16_db-init.sh) | db container | Refuses to start without `POSTGRES_PASSWORD`, then hands off to the official Postgres entrypoint. |
| [`backend/app/redis/redis-init.sh`](../backend/app/redis/redis-init.sh) | redis container | Writes `/tmp/redis.conf` (port 6479, AOF, 256 MB LRU, expired-key events), then starts Redis with `--requirepass`. |
| [`frontend/publish.sh`](../frontend/publish.sh) | frontend container | Installs dependencies, builds the SPA into `/tmp`, publishes to the `spa_dist` volume and watches `src/` + `package.json` to republish. |
| [`frontend/dev.sh`](../frontend/dev.sh) | `frontend-dev` profile | Runs `predev` (shared sync), hands the generated copy back to the mount owner, then starts Vite with `--ignore-scripts`. |
| [`backend/scripts/sync-shared.mjs`](../backend/scripts/sync-shared.mjs) | backend `prebuild`/`predev`, `make shared` | Copies `common/src` to `backend/src/__shared__`; `--check` compares instead. |
| [`frontend/scripts/sync-shared.mjs`](../frontend/scripts/sync-shared.mjs) | frontend `prebuild`/`predev`, `make shared` | Same for `frontend/src/__shared__`. |
| [`backend/app/ludo-engine/scripts/sync-shared.mjs`](../backend/app/ludo-engine/scripts/sync-shared.mjs) | engine `prebuild`/`predev`, `make shared` | Same for the engine tree. |

## Boot Sequence

1. `make` runs `env`, which requires `.env` and every key in `CORE_VARS`, `OAUTH_VARS`
   and `TUNNEL_VARS`; it also writes the current `LAN_IP`.
2. `make` runs `shared`, regenerating all three `src/__shared__` copies.
3. `make build` runs `docker compose build`; Compose supplies `common/` as the named
   `shared` build context to every image that needs it.
4. `make start` runs `docker compose up -d`.
5. `db` starts Postgres after validating `POSTGRES_PASSWORD`; `redis` starts with the
   password and AOF.
6. `backend` waits for healthy `db`/`redis`, runs `docker-entrypoint.sh`, pushes the
   Prisma schema and starts `node dist/main.js`.
7. `ludo-engine` starts `node dist/index.js` on 3001 and connects to Redis.
8. `frontend` runs `publish.sh`, builds the SPA into the `spa_dist` volume and stays
   alive watching for changes.
9. `nginx` waits for the backend health check and starts the TLS proxy on 443/444,
   serving `spa_dist` read-only.

`studio` is an optional Compose service that reuses the backend image but skips the
entrypoint, so it never races the backend's `prisma db push`.

## Build Sequence

### Backend image

`npm install` → copy the tree → `COPY --from=shared /src ./src/__shared__` →
`prisma generate` → `npm run build` (`nest build`) → production image with `dist/`,
`generated/`, `prisma/`, `node_modules/` and the entrypoint.

### Engine image

`npm install` → copy `tsconfig.json`, `scripts/` and `src/` →
`COPY --from=shared /src ./src/__shared__` → `npm run build` → production image with
`node_modules/`, `dist/` and `package.json` → `npm start`.

### Frontend image

`npm install` → copy the tree → `publish.sh`:
`npm install` (retried because the anonymous `node_modules` volume can lag the
lockfile) → `npm run build` (`tsc -b && vite build`) → replace `/export/*` only after
a successful build → watch `src/` and `package.json`. A failed build keeps the last
good published SPA in place.

`BUILD_OUT_DIR=/tmp/dist-out` and `BUILD_PUBLIC_DIR=/tmp/public-safe` keep the build
outside the bind mount, avoiding the Docker Desktop VirtioFS `ENOLCK` failure. Copying
public files is staged and retried per file.

### Nginx / database images

`nginx/Dockerfile` copies `nginx.conf` and `app.inc`, generates a one-year self-signed
certificate for `localhost`, and runs `nginx.sh`. The db and redis Dockerfiles only
add their init scripts; the base images do the rest.

## Development Sequence

`make dev`:

1. `down`, `env`, `shared`;
2. `docker compose --profile dev watch`;
3. `frontend-dev` runs `dev.sh`, which syncs shared constants, restores host ownership
   of the generated copy and starts Vite on 8080;
4. `compose watch` rebuilds/restarts `backend` and `ludo-engine` on their source
   changes;
5. the production path stays available at `https://localhost:8443`.

## Shared Constants Sync

`common/src` is not a package. Each build is its own TypeScript root, so the three
`sync-shared.mjs` copies generate `src/__shared__` in each tree. The copies are
gitignored build output and must never be hand-edited.

The script:

- searches `LUDO_COMMON_SRC`, `../common/src`, `../../../common/src`, then
  `/common/src`;
- identifies the source by `timing.constants.ts`;
- copies only top-level `*.ts` files;
- with `--check`, reports changed/missing/stale files and exits non-zero.

`make shared` runs all three. `prebuild`/`predev` run the matching one automatically.
Images get the files from Compose's `shared` additional build context.

## Maintenance Scripts

These are not on the boot path:

| File | Purpose |
|------|---------|
| [`frontend/scripts/vendor-fonts.mjs`](../frontend/scripts/vendor-fonts.mjs) | Re-vendors the Atkinson/Comfortaa woff2 faces and regenerates `src/styles/fonts.css`. Run only when upgrading fonts; the generated CSS and font files are committed. |
| [`backend/prisma/seed.ts`](../backend/prisma/seed.ts) and the other `seed*.ts` files | Development seed data. See [Backend-seeding-system(Dev).md](<backend/Backend-seeding-system(Dev).md>). |
| [`backend/prisma/sync_leaderboard.ts`](../backend/prisma/sync_leaderboard.ts) | Standalone Redis leaderboard rebuild. |
| [`backend/prisma/drop-all.sql`](../backend/prisma/drop-all.sql), [`backend/prisma/truncate-all.sql`](../backend/prisma/truncate-all.sql) | Clean-reset helpers used by `npm run db:fresh` / `db:reset`. |

## Verification

```bash
# Every shared copy matches common/src
node backend/scripts/sync-shared.mjs --check
node frontend/scripts/sync-shared.mjs --check
node backend/app/ludo-engine/scripts/sync-shared.mjs --check

# The scripts parse
node --check backend/scripts/sync-shared.mjs
node --check frontend/scripts/sync-shared.mjs
node --check backend/app/ludo-engine/scripts/sync-shared.mjs

# Compose sees the expected services
docker compose config --services
```

