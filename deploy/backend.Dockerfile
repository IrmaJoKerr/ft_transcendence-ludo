# syntax=docker/dockerfile:1
# Deployed backend image (Render). Multi-stage: builds the frontend SPA and the
# NestJS backend, then bundles the SPA into the backend image at /app/public so
# the SPA, /api AND /socket.io all share ONE origin — the auth cookies are
# sameSite: lax, so a split-origin SPA would silently break login.
#
# NOT used by the local compose stack (backend/Dockerfile is) — that keeps the
# local/nginx path unchanged. The build context must be the repo root so both
# frontend/ and backend/ can be copied:
#   docker build -f deploy/backend.Dockerfile .
#
# Debian (glibc) rather than alpine, on purpose: the committed package-lock.json
# records native optional deps for the platform it was generated on, and
# lightningcss / @tailwindcss/oxide are present only as the glibc variants. npm
# will not add the musl ones to an existing lock, so an alpine build fails in the
# SPA step with "Cannot find module '../lightningcss.linux-x64-musl.node'". All
# three stages therefore share one glibc base, which also keeps the native
# modules (sharp, bcrypt) consistent between builder and runtime. Target is
# linux/amd64, which is what Render builds.
#
# Required runtime env (set via Render): DATABASE_URL (Supabase session-pooler
# URI), REDIS_URL (Upstash rediss://), ENGINE_URL (the engine's URL), JWT_SECRET,
# ENGINE_JWT_SECRET, OAUTH_STATE_SECRET, ENGINE_API_KEY, FRONTEND_URL, and the
# OAuth client ids/secrets/callbacks. docker-entrypoint.sh runs `prisma db push`
# on boot, so the Supabase schema is created/updated automatically.

# ── Frontend stage: build the SPA ───────────────────────────────────────────
FROM node:22-bookworm-slim AS frontend
WORKDIR /fe
COPY frontend/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY frontend/ ./
# `common/src` is the shared source every tree's `prebuild` syncs into its own
# gitignored `src/__shared__`. The build context here is the repo root, so it is
# one COPY away; without it `sync:shared` has no source beside the tree and the
# frontend build fails before `tsc` runs.
COPY common/src ./src/__shared__/
RUN npm run build

# ── Backend stage: build the NestJS app ─────────────────────────────────────
FROM node:22-bookworm-slim AS backend
WORKDIR /be
# bcrypt builds from source; sharp ships prebuilt binaries (no libvips needed).
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY backend/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY backend/ ./
# Same shared source as the frontend stage: `npm run build` runs the
# `sync:shared` prebuild, which needs either `common/src` beside the tree or an
# existing `src/__shared__`. This copies it into the exact place that prebuild
# looks for its own output, so it finds the files already in place and skips.
COPY common/src ./src/__shared__/
ARG DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder"
RUN npx prisma generate
RUN npm run build

# ── Runtime: backend + SPA ──────────────────────────────────────────────────
FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=backend /be/dist ./dist
COPY --from=backend /be/generated ./generated
COPY --from=backend /be/prisma ./prisma
COPY --from=backend /be/prisma.config.ts ./
# tsconfig.json is needed at runtime too: `prisma db seed` shells out to
# ts-node --project tsconfig.json, which fails without it.
COPY --from=backend /be/tsconfig.json ./
COPY --from=backend /be/package*.json ./
# Reuse the deps the builder stage installed (same base image, same lockfile)
# instead of hitting the npm registry a second time.
COPY --from=backend /be/node_modules ./node_modules
# The built SPA — what ServeStaticModule (backend/src/app.module.ts) serves at /.
COPY --from=frontend /fe/dist ./public
COPY backend/docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]
