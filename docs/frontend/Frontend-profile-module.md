# Frontend Profile Page

This document describes the profile page, its career statistics, history and friends panel.

## Table of Contents

- [Overview](#overview): User profile with statistics, match history and a friends panel
- [Files](#files): Source file inventory
- [Key Types / Interfaces](#key-types--interfaces): Profile, match history, and friend types
- [Core Logic / Flow](#core-logic--flow): Data fetching, and when it repeats
- [Dependencies](#dependencies): Internal and external dependencies


---
---


## Overview

The Profile page (`/profile`) shows a user's profile with statistics, recent match history and a friends panel. It is a full-screen route (rendered directly by the router); the page mounts its own `NavDock`. The route is signed-in only.

1. **Profile header**: the player's display name plus their username (shown so others can add them by username), a status indicator, avatar initials, rating and the date the account was created. The window title bar (`// SQUAD LEADER PROFILE • NAME ( USERNAME: handle )`) ends with a click-to-copy button that puts the handle on the clipboard (`profile.usernameCopy` → `profile.usernameCopiedOk` for 1.5 s, `profile.copyUsernameTooltip` on hover, UI beep). It closes the line the way `// ROOM: {{code}} [COPY]` closes the PvP badge, because the handle is the immutable identifier while the display name can be renamed.
2. **Stats grid**: six cards: wins, losses, win rate, best streak, wins against humans and wins against bots (see *The career strip* below).
3. **Recent matches**: each game with the other human players' names, the result (victory, defeat or draw), pieces in goal and the date. From 1024 px the profile shell is `100dvh` (`page-fit-shell` / `page-fit-column`), so the match-history tab body and the friends sidebar are the only scrollers and each carries `.scroll-surface`'s stable gutter; below 1024 px the document scrolls. A game against bots lists only you. An `ABANDONED` row is a third state rather than a result: it shows the tallies it held, no rating movement, and the amber `--accent-yellow` instead of the state pair's green or red. An own row also carries a **comms-logs modal trigger** (`SHOW COMMS LOGS (n)`) that opens the stored lines, oldest first, in a centred retro window: the header stays fixed while the feed scrolls inside a panel capped at `min(680px, 100vw - 2rem)` wide and `min(80vh, 720px)` tall; the X, Escape and a backdrop press close it, and focus returns to the trigger. The sender's name takes that seat's live `COL` hue, while the body keeps the live card's own-line cyan and other-line text colour, and a system line stays centred and muted. It is the same stored match channel the room's plate names, so the label borrows its vocabulary (`COMMS`, as in `# ENCRYPTED COMMS` and `INVITE COMMS`) rather than calling it a transcript. A PvE row and a row without stored chat say `N/A`, and a friend's view has no trigger at all because the API ships `chat` to the row's own account only.
4. **Friends panel**: friends with their online status and their rating; shown only on your own profile.
5. **Avatar actions (own profile)**: the `EDIT AVATAR`, `RESET` and `EDIT PROFILE` buttons, and below them a **message area with a fixed height**. The area shows upload and reset errors in red, and the photo-load warning (`profile.photoLoadError`) in the amber `--accent-yellow`. Because the height is fixed, a longer translation in Malay or French wraps onto more lines without moving the content below it.
6. **Blocked card**: a block between the viewer and this player degrades the whole page (see *Blocked profile* below).

When the page loads it reads the profile first, then the game history, achievements and friends **only if the profile came back `visibility: 'full'`**. It reads them again when the username changes or the edit modal closes. It does **not** repeat on a timer. A refresh after **Unblock** shows the full page again.

### The career strip

The strip under the two rating blocks is one grid, `repeat(auto-fit, minmax(150px, 1fr))`, so the
row fits as many cards as its width allows and stretches them to fill it, instead of dividing it
four ways whatever the width is: six share one line at a full window, and the count steps down
(five, four, three) as the page narrows. 150 px is the floor because it is the width at which the
label (`VICTORIES`) and the 1.6 rem number both still fit on one line. Where six does not divide
the tracks the last row ends short, which is the tail a fixed four-column strip had at every width.

| card | key | reads |
| --- | --- | --- |
| VICTORIES | `profile.victoriesStat` | `stats.wins`, captioned `OF {{gamesPlayed}} MATCHES` |
| DEFEATS | `profile.defeatsStat` | `stats.losses`, same caption |
| WIN RATIO | `profile.winRatioStat` | `wins / gamesPlayed`, drawn as a number and a bar |
| BEST STREAK | `profile.bestStreakStat` | `stats.bestWinStreak`, captioned `CURRENT: {{winStreak}}` |
| HUMAN WINS | `profile.humanWinsStat` | `stats.humanWins`, captioned `PvP MATCHES` |
| BOT WINS | `profile.botWinsStat` | `stats.botWins`, captioned `PvE MATCHES` |

The caption names the *mode* rather than repeating the label, because "human wins" on its own
does not say whether it counts a lobby duel, a room invite or a PvE seat.

`stats.lastRatingDelta` is deliberately **not** a card: it is the swing one match applied, not a
career total, so it is a chip beside `CURRENT ELO` (`profile.ratingDeltaChip`, `LAST +12`), in the
state pair's "on" when positive and its "off" when negative (`--state-on` / `--state-off`, the two
themes' own values), with `profile.ratingDeltaHint` on hover and **hidden at zero**: an unrated
player has no change to report, and a `LAST 0` chip would read as a bug.

Every one of those numbers arrives on the payload. The win rate is the only value the page derives
(`wins / gamesPlayed`), and it stays derived rather than becoming a stored column; the split and
the delta are printed as they come, the delta only gaining its sign.


`GET /api/user/:username` answers `200` with `visibility: 'blocked-by-you' | 'blocked-by-them'` and identity + avatar only; the three collateral reads are skipped (they would `403 USER_BLOCKED`, the read path's own code: *"This section is hidden because of a block between you and this user"*). `BlockedProfileCard` in the same file then renders the avatar, the name and the same click-to-copy `@username` chip (`UsernameCopyChip`; a block hides the relationship, not the identifier), a `CONTACT UNAVAILABLE` notice, and:

| `visibility` | Copy | Action |
|---|---|---|
| `blocked-by-you` | `profile.blockedByYou` | **UNBLOCK** (`POST /api/friends/unblock/:userId`, then bumps `profileRefresh` so the effect refetches) |
| `blocked-by-them` | `profile.blockedByThem`: *"You have been blocked by this user."* | **RETURN TO MY PROFILE** only |

A mutual block reports `blocked-by-you` (the viewer's own block is the one they can lift); after unblocking, the refetch reports `blocked-by-them`.


---
---


## Files

| File | Role |
|------|------|
| [`src/pages/Profile/`](../../frontend/src/pages/Profile/index.ts) | Profile page component |
| [`src/components/NavDock.tsx`](../../frontend/src/components/NavDock.tsx) | The seated navigation dock (profile page is full-screen) |
| [`src/store/`](../../frontend/src/store/index.ts) | `useApp` for authentication state, presence and API (Application Programming Interface) calls |
| [`src/theme.ts`](../../frontend/src/theme.ts) | `STATUS_STYLE` (and the `PresenceStatus` type) for the status indicator |
| [`src/pages/Profile/Profile.tsx`](../../frontend/src/pages/Profile/Profile.tsx) | The page: identity card, stats, achievements, match history, archived transcripts, friends panel, edit/delete/block actions. |
| [`src/pages/Profile/TranscriptRow.tsx`](../../frontend/src/pages/Profile/TranscriptRow.tsx) | One archived match's transcript row and the `CommsLogsModal` that scrolls it. |
| [`src/pages/Profile/achievementDefs.ts`](../../frontend/src/pages/Profile/achievementDefs.ts) | The 16 visible achievement definitions: key, icon, title/description keys and thresholds. |
| [`src/pages/Profile/BlockedProfileCard.tsx`](../../frontend/src/pages/Profile/BlockedProfileCard.tsx) | The reduced profile shown when either side has blocked the other. |
| [`src/pages/Profile/profileTypes.ts`](../../frontend/src/pages/Profile/profileTypes.ts) | `ProfileVisibility`, `UserProfile`, `MatchHistoryRow`, `RoomRules`, `TranscriptLine` and `MatchHistory`. |
| [`src/pages/Profile/UsernameCopyChip.tsx`](../../frontend/src/pages/Profile/UsernameCopyChip.tsx) | The username chip with its copied feedback. |
| [`src/pages/Profile/useUsernameCopy.ts`](../../frontend/src/pages/Profile/useUsernameCopy.ts) | Clipboard write, copied-state timeout and failure fallback. |


---
---


## Key Types / Interfaces

### UserProfile

```typescript
{
  id: string;  // Unique ID
  username: string;  // Player's username
  displayName?: string;  // Name shown in the game
  avatarStyle: string | null;  // Avatar style name
  avatarV?: number;  // Avatar record stamp, applied as the photo URL's `?v=`
  visibility?: 'full' | 'blocked-by-you' | 'blocked-by-them';  // Defaults to full
  hasAvatarPhoto: boolean;  // Whether a custom photo is uploaded
  stats?: {  // The career row (PlayerStats); every stat below reads it
    rating: number;  // Player's rating (score)
    highestRating: number;  // Best rating ever reached
    gamesPlayed: number;  // Finished games
    wins: number;  // Games won
    losses: number;  // Games lost
    winStreak: number;  // Wins in a row right now
    bestWinStreak: number;  // Longest winning streak ever
    botWins: number;  // Rank-1 finishes in PvE
    humanWins: number;  // Rank-1 finishes in PvP
    lastRatingDelta: number;  // The swing the last match applied
  } | null;  // null on a blocked payload
  createdAt: string;  // When the record was created
  status: 'online' | 'playing' | 'offline';  // Current status
}
```

A blocked payload carries only `id`, `username`, `displayName`, `avatarStyle`, `hasAvatarPhoto`,
`avatarV` and `visibility`: the `stats` row and `status` are **absent**, not zeroed, which is why the
page branches on `visibility` before reading any of them.

### MatchHistory

```typescript
{
  games: Array<{  // One row per finished match, newest first
    gameId: string;  // The engine's match id
    playedAt: string;  // When the match started (the printed date)
    durationMs: number;  // How long it took
    gameType: 'PVP' | 'PVE';  // Match type
    gameModes: {  // The room as played: `{}` is a standard room
      clashEnabled?: boolean;
      noSafeZones?: boolean;
      freeExit?: boolean;
      clashKeyShift?: number;
      captureFx?: boolean;
      playerCount?: number;
    } | null;
    color: string;  // Seat color
    rank: number | null;  // Position in the ranking (the room's player count on an abandoned row)
    status: 'COMPLETED' | 'ABANDONED';  // The row's third state: abandoned is neither a win nor a loss
    ratingDelta: number;  // The clamped delta that was applied (never recomputed; 0 on an abandoned row)
    totalTurns: number;  // Turns this seat took
    totalCaptures: number;  // Pieces knocked off
    piecesInGoal: number;  // Pieces finished (0-4)
    piecesLost: number;  // Pieces this seat lost
    threeSixes: number;  // Three-six forfeits
    clashAttacksWon: number;  // Clash rounds won attacking
    clashDefendsWon: number;  // Repulses
    clashAttacksLost: number;  // Clash rounds lost attacking
    clashDefendsLost: number;  // Clash rounds lost defending
    clashWallBattlesWon: number;  // Wall Breaker chains won
    clashWallsAttacked: number;  // Landings on a wall
    clashWallsDefended: number;  // Walls that held
    participants: Array<{  // Snapshot of every seat, bots included
      username: string;  // Player's username (a bot's id: bot-<color>)
      displayName: string;  // Player's display name
      avatarStyle: string | null;  // Avatar style name
      hasAvatarPhoto: boolean;  // Whether a custom photo is uploaded
      color: string;  // Seat color
      rank: number | null;  // Position in the ranking
      isBot: boolean;  // true for a bot seat
      abandoned?: boolean;  // The seat left before the match finished
      piecesInGoal?: number;  // Pieces home, when the report carried it
    }>;
    // The room's channel, owner-only: the API ships both fields to the row's own
    // account and omits them entirely for a friend, so the modal trigger is never
    // rendered for anyone else. Absent on a PvE row (no channel was ever recorded).
    chat?: Array<{
      id: string;  // `game:<gameId>:<seq>`, the React key
      senderId: string;  // '' on a system line
      senderName: string;
      text: string;  // '' on a system line
      at: number;  // engine clock (ms)
      senderColor?: string;  // Semantic seat name (RED/GREEN/YELLOW/BLUE), resolved through COL
      kind?: 'system';
      code?: 'left' | 'started';  // a system line's locale key, never prose
    }>;
    chatTruncated?: boolean;  // The payload was cut at 400 lines: never rendered as complete
  }>;
  pagination: {  // The page fields are nested, which is what the API returns
    page: number;  // Page number
    limit: number;  // Items per page
    total: number;  // Rows kept for this player (at most 50)
    totalPages: number;  // 3 at the retention cap
  };
}
```

### Friend

```typescript
{
  id: string;  // Unique ID
  username: string;  // Player's username
  displayName?: string;  // Name shown in the game
  avatarStyle: string | null;  // Avatar style name
  hasAvatarPhoto?: boolean;  // Whether a custom photo is uploaded
  rating: number;  // Player's rating (score)
  friendsSince: string;  // When the friendship started
  status: 'online' | 'playing' | 'offline';  // Current status
}
```


---
---


## Core Logic / Flow

### Page Load

```mermaid
sequenceDiagram
    participant App
    participant Profile as Profile.tsx
    participant API as Backend
    participant Store as useApp

    App->>Profile: Mount (full-screen route)
    Profile->>Profile: Read ?u= query or use logged-in user
    Profile->>API: GET /api/user/:username
    alt visibility = 'full'
        Profile->>Profile: applyAvatarChange(id, { has, style, v: avatarV })
        Profile->>API: GET /api/user/:username/games
        Profile->>API: GET /api/achievements?username=
        Profile->>API: GET /api/friends?username=
        API-->>Profile: games, achievements, friends
        Profile->>Profile: Render stats, matches, friends sidebar
    else a block between viewer and target
        Note over Profile,API: the three reads are skipped (they would 403)
        Profile->>Profile: Render BlockedProfileCard (identity + avatar + notice)
    end
```

### Data Refresh

```mermaid
sequenceDiagram
    participant Profile
    participant API

    Note over Profile,API: Read once on mount, and again when the username changes,
    Note over Profile,API: the edit modal closes or Unblock bumps profileRefresh
    Profile->>API: GET /api/user/:username
    alt visibility = 'full'
        Profile->>API: GET /api/user/:username/games?page=1&limit=20
        Profile->>API: GET /api/achievements?username=
        Profile->>API: GET /api/friends?username=
        API-->>Profile: profile, games, achievements, friends
    else blocked
        API-->>Profile: identity + avatar only
    end
    Profile->>Profile: Re-render with the data (no repeating timer)
```


---
---


## Achievements (own profile)

Your own profile renders the 16 achievements defined by `ACHIEVEMENTS_DEF` in `achievementDefs.ts`. The thresholds match the backend registry, which is the version that runs (see [Backend-achievements-module.md](../backend/Backend-achievements-module.md)). Match types are PvP (player versus player) and PvE (player versus environment, against bots).

| Key | Requirement |
|-----|-------------|
| `achFirstBlood` | 1 win (PvP or PvE) |
| `achOnFire` | `PlayerStats.winStreak` >= 2 |
| `achDiceMaster` | 3 wins |
| `achBabySteps` | 1 bot win |
| `achTheDiceLoveMe` | 3 bot wins |
| `achTactician` | 5 wins |
| `achMaster` | 8 wins |
| `achGrandBotMaster` | 12 wins |
| `achWorldChampion` | 15 wins |
| `achft_Transcendence` | 10 PvP wins (PvE never counts) |
| `achLoveTheMachine` | 3 consecutive PvE games, any outcome (a PvP game resets it) |
| `achSpeedDemon` | win in under 30 minutes (`MatchHistory.durationMs`) |
| `achUnstoppable` | 3 captures in a single game |
| `achSteadyDefender` | 2 clash rounds won as defender in one clash-mode game |
| `achMercilessAttacker` | 2 clash rounds won as attacker in one clash-mode game |
| `achTearDownThisWall` | Break 2 walls in one clash-mode game |

Hotseat games never count towards any achievement. The badge/tab counter shows `unlocked / 16`.


---
---


## Dependencies

| Dependency | Purpose |
|-----------|---------|
| [`store/store.tsx`](../../frontend/src/store/store.tsx) | `useApp()` for `user` and navigation |
| [`router.tsx`](../../frontend/src/router.tsx) | `useRoute()` to read the `?u=` query parameter |
| [`theme.ts`](../../frontend/src/theme.ts) | `STATUS_STYLE` and the `PresenceStatus` type for the profile/friends status dots |
| [`api.ts`](../../frontend/src/api.ts) | `translateErrorCode()`, which turns an error code from a `fetch` response into text in the user's language |
| [`components/UserAvatar.tsx`](../../frontend/src/components/UserAvatar.tsx) | Renders the avatar; `onPhotoError` runs when a photo fails to load |
