# User Module

This document describes public profiles, game history and avatar management.

## Table of Contents

- [Overview](#overview): User profiles, game history, and avatar management
- [Files](#files): Every source file in the module and its role
- [Key Types / Interfaces](#key-types--interfaces): Response shapes
- [API Endpoints](#api-endpoints): Profile, games, avatar CRUD
- [Core Logic / Flow](#core-logic--flow): Mermaid sequence diagrams
- [Logic Paths Summary](#logic-paths-summary): Decision trees
- [Dependencies](#dependencies): Internal services this module relies on


---
---


## Overview

The User module manages user profiles, game history, and avatar images.

1. **Profile**: `GET /api/user/:username` returns the profile as the caller is allowed to see it: full stats, or the degraded identity-and-avatar card when a block sits between the viewer and that player.
2. **Game history**: `GET /api/user/:username/games` returns paginated past games (`403 USER_BLOCKED` on a block).
3. **Avatar upload**: `POST /api/user/avatar` accepts a multipart image (max 2 MB, PNG/JPEG/GIF/WebP).
4. **Avatar retrieval**: `GET /api/user/id/:userId/avatar` returns the binary image (keyed by the immutable user id, so a rename cannot break it).
5. **Avatar deletion**: `DELETE /api/user/avatar` removes the custom avatar.

Every route here is `JwtAuthGuard`-protected. The profile gate is the pair, not the click: a deep link or `curl` reaches the service with no client router behind it.

> The avatar pipeline: where the bytes live, the shared Redis record the engine reads, the caching
> and freshness rules, and how a failed load is handled: is described in full in
> [`Avatar-system.md`](../Avatar-system.md). The block model itself is in
> [`Backend-friends-module.md`](Backend-friends-module.md).


---
---


## Files

| File | Role |
|------|------|
| [`user.controller.ts`](../../backend/src/user/user.controller.ts) | HTTP routes: profile, games, avatar CRUD (all JWT) |
| [`user.service.ts`](../../backend/src/user/user.service.ts) | Business logic: Prisma queries for user data, the pair gate via `BlockStateService` |
| [`user.module.ts`](../../backend/src/user/user.module.ts) | NestJS module: registers the controller and service and imports `PresenceModule`, `NotificationModule`, `AvatarMetaModule`, `AvatarThumbnailModule`, `BlockStateModule` and `FriendshipEventsModule` |



---
---


## Key Types / Interfaces

### PublicProfileResponse

```typescript
{
  id: string;  // Unique ID
  username: string;  // Player's username
  displayName: string;  // Name shown in the game
  avatarStyle: string;      // Avatar style (from User)
  stats: {                  // The career row (PlayerStats), read in the same query
    rating: number;         // Career rating
    highestRating: number;  // Peak rating
    gamesPlayed: number;    // Finished games
    wins: number;           // Games won
    losses: number;         // Games lost
    winStreak: number;      // Wins in a row right now
    bestWinStreak: number;  // Longest winning streak ever
    botWins: number;        // Wins against bots
    humanWins: number;      // Wins against humans
    lastRatingDelta: number; // The swing the last match applied
  } | null;                 // null on a blocked payload
  hasAvatarPhoto: boolean;  // Whether a custom photo is set (from avatarPhotoContentType)
  createdAt: string;  // When the record was created
  status: 'online' | 'playing' | 'offline';  // From PresenceService (Redis)
}
```

### GameHistoryItem

```typescript
{
  gameId: string;  // The engine's match id
  playedAt: string;  // When the match started (the sort key and the printed date)
  durationMs: number;  // How long it took
  gameType: 'PVP' | 'PVE';  // Game mode
  gameModes: {  // The room as played (room-rules.ts), plus playerCount
    clashEnabled?: boolean;
    noSafeZones?: boolean;
    freeExit?: boolean;
    clashKeyShift?: number;
    captureFx?: boolean;
    playerCount?: number;
  } | null;
  color: 'RED' | 'GREEN' | 'YELLOW' | 'BLUE';  // Seat color
  rank: number;  // Position in the ranking
  ratingDelta: number;  // The clamped delta that was applied, stored with the row
  totalTurns: number;  // Turns this seat took
  totalCaptures: number;  // Pieces knocked off
  piecesInGoal: number;  // Pieces finished (0-4)
  piecesLost: number;  // Pieces this seat lost
  threeSixes: number;  // Three-six forfeits
  clashAttacksWon: number;  // Clash rounds won as attacker
  clashDefendsWon: number;  // Clash rounds won as defender (repulses)
  clashAttacksLost: number;  // Clash rounds lost as attacker
  clashDefendsLost: number;  // Clash rounds lost as defender
  clashWallBattlesWon: number;  // Wall Breaker chains won
  clashWallsAttacked: number;  // Landings on a wall
  clashWallsDefended: number;  // Walls that held
  participants: Array<{  // Snapshot of every seat, bots included
    username: string;  // Player's username (a bot's id: bot-<color>)
    displayName: string;  // Player's display name
    avatarStyle: string | null;  // Avatar style name
    hasAvatarPhoto: boolean;  // Whether the player has a custom avatar photo
    color: string;  // Seat color
    rank: number | null;  // Position in the ranking (null for a bot the engine never ranked)
    isBot: boolean;  // true for a bot seat
  }>;
}
```


---
---


## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/user/:username` | JWT | Profile as the caller may see it (`visibility`, pair-gated) |
| `GET` | `/api/user/:username/games` | JWT | Get paginated game history (`403 USER_BLOCKED` on a block) |
| `POST` | `/api/user/avatar` | JWT | Upload avatar image |
| `GET` | `/api/user/id/:userId/avatar` | JWT | Retrieve avatar image by user id (not pair-gated) |
| `DELETE` | `/api/user/avatar` | JWT | Delete current user's avatar |



---
---


## Core Logic / Flow

### 1. Get Public Profile

```mermaid
sequenceDiagram
    participant User
    participant Site as Your App
    participant Server as Backend
    participant DB as Database

    User->>Site: Open someone's profile page
    Site->>Server: GET /api/user/{username}
    Server->>DB: Look up that player
    alt Player not found
        Server-->>Site: 404 Not found
        Site-->>User: Show "player not found"
    else Found
        Server-->>Site: Public profile (rating, stats, no password)
        Site-->>User: Show the profile page
    end
```

### 2. Get Game History

```mermaid
sequenceDiagram
    participant User
    participant Site as Your App
    participant Server as Backend
    participant DB as Database

    User->>Site: Scroll to the match history section
    Site->>Server: GET /api/user/{username}/games?page=1&limit=20
    Server->>DB: Load that player's finished games
    DB-->>Server: Game history
    Server-->>Site: One page of games + page info
    Site-->>User: Show the game history list
```

### 3. Upload Avatar

```mermaid
sequenceDiagram
    participant User
    participant Site as Your App
    participant Server as Backend

    User->>Site: Pick a new avatar picture
    Site->>Server: POST /api/user/avatar (upload the image)
    Server->>Server: Check the size, the declared type and the actual image bytes
    Server->>Server: Save the picture on the profile, then update the shared avatar record
    Server->>Server: Push avatar_changed to this account's tabs, then friendship:changed
                    (accepted record) to every accepted friend with a socket open
    Server-->>Site: 200 { contentType }
    Site-->>User: Show the new avatar
```

### 4. Get Avatar

```mermaid
sequenceDiagram
    participant User
    participant Site as Your App
    participant Server as Backend

    User->>Site: Open a page that shows avatars
    alt No photo known (hasAvatarPhoto is not true)
        Site->>Site: Render the DiceBear default — no request, no 404
    else Has an avatar
        Site->>Server: GET /api/user/id/{userId}/avatar, plus ?v=stamp once a change is known
        Server-->>Site: The image file
        Site-->>User: Show the picture
    end
```

### 5. Delete Avatar

```mermaid
sequenceDiagram
    participant User
    participant Site as Your App
    participant Server as Backend

    User->>Site: Click "Remove my avatar"
    Site->>Server: DELETE /api/user/avatar
    Server->>Server: Delete the saved picture, then set has: false in the shared record
    Server->>Server: friendship:changed to every accepted friend (avatar back to generated)
    Server-->>Site: 200 { ok: true }
    Site->>Site: Set hasAvatarPhoto = false
    Site-->>User: Show the default avatar again (no photo request)
```


---
---


## Logic Paths Summary

### Get Public Profile Path
```
GET /api/user/:username  (JWT)
  ├── user.findUnique({ username })
  │   ├── null → 404
  │   └── found → avatarMeta.syncFromUser(row)
  │        (read first, write only when has/style diverge; returns the record's `v`)
  ├── blockState.between(callerId, user.id)
  │   ├── 'none' → full profile: the PlayerStats row + presence status + visibility: 'full' + avatarV
  │   └── otherwise → 200 with the degraded shape: id, username, displayName,
  │        avatarStyle, hasAvatarPhoto, avatarV, visibility: 'blocked-by-you' | 'blocked-by-them'
  │        (no createdAt, no stats row, no presence)
  └── A block is never a 403 here: the page still renders, degraded
```

### Get Game History Path
```
GET /api/user/:username/games?page=&limit= (JWT)
  ├── user.findUnique({ username }) → null → 404
  ├── blockState.assertUnblocked(callerId, user.id) → any block → 403 USER_BLOCKED
  ├── matchHistory.findMany({ where: { user_id }, orderBy: { playedAt: 'desc' }, skip, take })
  ├── Map to GameHistoryItem[] (the row's own counters, gameModes and participants
  │   snapshot: no join, and no recomputation of ratingDelta)
  └── Return { games, pagination: { page, limit, total, totalPages } }
```

### Upload Avatar Path
```
POST /api/user/avatar (JWT)
  ├── FileInterceptor('avatar') — max 2MB, allowed: png/jpeg/gif/webp
  ├── build the 256 px WebP thumbnail, then write photo and thumbnail in one user.update
  └── 200 { contentType }
```

### Get Avatar Path
```
GET /api/user/id/:userId/avatar
  ├── getAvatarById(userId): serve avatarThumb when present, otherwise avatarPhoto
  │   ├── null → 404 (Cache-Control: no-store, so it is never cached)
  │   └── found → res.set(Content-Type), send binary
  │              (Cache-Control: public, no-cache, no-transform + ETag)
  └── Note: the base URL is stable (Express answers 304 when the bytes are
      unchanged). After a change the client appends `?v=<stamp>` : a
      byte-identical URL can otherwise be served from the browser's in-memory
      image cache with no request at all, so `no-cache` alone never revalidates.
  └── Note: a client only calls this route when it knows a photo exists
      (AvatarMetaService's Redis record, surfaced in payloads and in the
      engine's PlayerMeta), so a photo-less user produces no 404 at all.
```

### Avatar Metadata Cache (AvatarMetaService)
```
avatar:<userId>  →  { has: '0'|'1', style: '<dicebear style>', v: '<epoch ms>' }

  ├── Written AFTER the Postgres write in register / OAuth-create / upload /
  │   delete (Redis-first could leave has=1 with no bytes → a guaranteed 404).
  ├── Read by the ludo-engine, which has no database access of its own, at
  │   join time : that is how a seat knows whether its player has a photo.
  ├── Repaired from Postgres on /me and profile reads (syncFromUser): a repair,
  │   not a touch — it reads the record first and writes only when has/style
  │   diverge, so `v` does not move on every profile view; the profile payload
  │   echoes it as avatarV for the card's `?v=`.
  └── Redis is a cache, never the truth : a miss means has=false, and Postgres
      stays authoritative for the bytes.
```

### Delete Avatar Path
```
DELETE /api/user/avatar (JWT)
  ├── clear avatarPhoto, avatarPhotoContentType, avatarThumb and avatarThumbContentType
  ├── write has: false to the shared avatar record
  └── 200 { ok: true }
```


---
---


## Dependencies

| Dependency | Purpose |
|-----------|---------|
| `PrismaService` | Database access (User, PlayerStats, MatchHistory models) |
| `PresenceService` | `status` (`online`/`playing`/`offline`) on the public profile |
| `NotificationService` | Two owner-only events per avatar change: a persisted `profile_updated` self-confirmation (`items: ['avatar']` - the actor's own bell row and toast, and the only audience) plus the transient `avatar_changed` state sync pushed with `notifyTransient()` (never `broadcast()`: no other account is told, so an already-open view elsewhere catches up on its next profile/roster fetch) |
| `AvatarMetaService` | Keeps the shared `avatar:<userId>` Redis record in sync (see `Avatar-system.md`) and supplies the profile's `avatarV` stamp |
| `BlockStateService` | The pair gate: one `pairKey` lookup that returns `none`, `viewer-blocked-target`, `target-blocked-viewer` or `both`, plus the `403 USER_BLOCKED` assert the collateral reads use. Prisma-only, so reading a profile never drags `MatchModule` in |
| `JwtAuthGuard` | Protects every route: profile, games, avatar read/write/delete |
