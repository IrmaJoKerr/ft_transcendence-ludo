# Frontend Home Page

This document describes the signed-in home dashboard and its arcade hero.

## Table of Contents

- [Overview](#overview): Main landing page for signed-in users
- [Files](#files): Source file inventory
- [Key Types / Interfaces](#key-types--interfaces): Data shapes
- [Core Logic / Flow](#core-logic--flow): Mermaid sequence diagram of home rendering
- [Logic Paths Summary](#logic-paths-summary): Decision trees for content display
- [Dependencies](#dependencies): Internal and external dependencies


---
---


## Overview

The Home page is the main landing page after login (`/home`, full-screen). It also acts as the player dashboard, and shows:

1. **Hero header**: the localized brand title, a greeting with the player's display name, and a live online-player count pushed over the session socket (`counts:online` from the store, no request).
2. **Arcade panel**: a window titled with the localized arena title, holding a 720×400 canvas that draws the sun, the star field, the horizon grid and the localized marquee, with a "press start" overlay. Clicking it, or pressing Space or Enter, opens `/gamelobby`.
3. **Friends widget**: read from `GET /api/friends` + `GET /api/friends/requests` once, then kept current by `friendship:changed` records on the session socket; shows live presence status.
4. **Notifications**: bell icon and toasts from `useNotifications()`, which listens on the session socket (`notification` frames, plus the `notifications:unread` snapshot on connect).
5. **Footer**: the copyright line and the Privacy Policy and Terms of Service modals.

> The Home page reads all of its data from the API; there is no mock data. It uses the retro/cyber styling (`NavDock`, the theme tables in `styles/themes/`).


---
---


## Files

| File | Role |
|------|------|
| [`src/pages/Home/`](../../frontend/src/pages/Home/index.ts) | Home page: hero header, arcade panel, friends list, footer |
| [`src/heroScenes.ts`](../../frontend/src/heroScenes.ts) | The two scenes (`SYNTHWAVE_80S_CFG`, `RETRO70_CFG`): the palette, the drift counters, the marquee colour, each still's placement and dim, the 70s card's two measured circles (`porthole`, `planet`), and the artwork both scenes are made of (`sceneArt`). The theme registry selects one through `THEME_BY_ID[theme].heroScene` |
| [`src/heroBackdrops/`](../../frontend/src/heroBackdrops/index.ts) | The attract-mode painters, split by job: the 80s and 70s cards, their shared scene state, the 70s traffic and the `paintHero` dispatch. The folder keeps the public path stable through its index |
| [`src/heroBackdrops/index.ts`](../../frontend/src/heroBackdrops/index.ts) | The public door: explicit re-exports of the scene-state types, `seedStars`, `createSceneState`, both painters and `paintHero` |
| [`src/heroBackdrops/heroBackdrops.ts`](../../frontend/src/heroBackdrops/heroBackdrops.ts) | The dispatch: `paintHero` sends one frame to `paintSynthwave` or `paintColony` on the scene's `kind` |
| [`src/heroBackdrops/sceneState.ts`](../../frontend/src/heroBackdrops/sceneState.ts) | `SceneState`, `Star`, `Meteor`, `Rock` and `HeroFrame`, `TAU`, the star seeders and `createSceneState` |
| [`src/heroBackdrops/synthwave.ts`](../../frontend/src/heroBackdrops/synthwave.ts) | The 80s card: `paintSynthwave`, the still's placement (`paintPlate`, `placePlate`, `plateCircle`), the drawn sunset and grid fallback, and `paintMarquee` |
| [`src/heroBackdrops/traffic.ts`](../../frontend/src/heroBackdrops/traffic.ts) | The 70s card's traffic: the porthole band, the meteor and rock seeders, and their per-frame advance and paint |
| [`src/heroBackdrops/colony.ts`](../../frontend/src/heroBackdrops/colony.ts) | The 70s card: `paintColony`, the frame mask keyed off the still and the sky layer the traffic is cut from |
| [`src/hooks/useHeroScene.ts`](../../frontend/src/hooks/useHeroScene.ts) | The cabinet's one canvas, one effect and one rAF loop; it preloads the still its scene names, and the marquee rides a ref so a language switch does not restart it |
| [`src/hooks/useNotifications.tsx`](../../frontend/src/hooks/useNotifications.tsx) | Notification bell + toasts (session socket, Redis bell) |
| [`src/components/UserAvatar.tsx`](../../frontend/src/components/UserAvatar.tsx) | Avatar rendering |
| [`src/components/NavDock.tsx`](../../frontend/src/components/NavDock.tsx) | The seated navigation dock (bar + chat slot) |
| [`src/components/NotificationToast/`](../../frontend/src/components/NotificationToast/index.ts) | Toast notifications |
| [`src/pages/Home/Home.tsx`](../../frontend/src/pages/Home/Home.tsx) | The page container: player snapshot, hero cabinet, friends widget, footer and legal-modal state. |
| [`src/pages/Home/HeroCabinet.tsx`](../../frontend/src/pages/Home/HeroCabinet.tsx) | The arcade cabinet around the hero canvas: frame, marquee, scene labels and the play/guest controls. |
| [`src/pages/Home/FriendsWidget.tsx`](../../frontend/src/pages/Home/FriendsWidget.tsx) | The friends column: online friends, presence labels, challenge/invite actions and the empty state. |
| [`src/pages/Home/HomeFooter.tsx`](../../frontend/src/pages/Home/HomeFooter.tsx) | Footer links, including the Privacy/Terms legal-modal opener. |
| [`src/pages/Home/homeStyles.ts`](../../frontend/src/pages/Home/homeStyles.ts) | `STATUS_STYLE` and the page-local style constants for the friends column. |


---
---


## Key Types / Interfaces

```typescript
type Friend = {
  id: string  // Unique ID
  username: string  // Player's username
  displayName?: string  // Name shown in the game
  avatarStyle: string | null  // Avatar style name
  avatarV?: number  // Avatar change stamp → the photo URL's `?v=`
  hasAvatarPhoto?: boolean  // Whether a custom photo is uploaded
  rating: number  // Player's rating (score)
  friendsSince: string | null  // When the current state began
  status: 'online' | 'playing' | 'offline'  // Online status
}

type PlayerStats = {
  rating: number  // Player's rating (score)
  highestRating: number  // Best rating ever reached
  totalGames: number  // Total games played
  wins: number  // Games won
  losses: number  // Games lost
  totalCaptures: number  // Total pieces captured
  totalPiecesInGoal: number  // Total pieces that reached home
  avgCapturesPerGame: number  // Average captures per game
}
```


---
---


## Core Logic / Flow

### Home Page Render

Sequence of steps when the home page loads.
```mermaid
sequenceDiagram
    participant App as App.tsx
    participant Home as Home.tsx
    participant Hook as useFriendships()
    participant API as Backend
    participant Store as store/store.tsx
    participant Notif as useNotifications()

    App->>Home: <Home /> (full-screen route)
    Home->>Notif: useNotifications() → bell + toasts
    Home->>Hook: mount
    Hook->>API: GET /api/friends + /api/friends/requests + /api/friends/blocked
    Home->>Store: onlineCount (pushed as counts:online)
    API-->>Hook: snapshot
    Hook-->>Home: friends (sorted by rating) + received requests
    Home->>Home: Render the arcade panel and the friends list
    Note over Home: No interval: friendship:changed updates the column and the<br/>request badge; counts:online updates the online badge
```

### Arcade attract-mode canvas

The arcade panel renders its scene on one 720×400 canvas, and the theme decides which scene. Sixty times a second `useHeroScene` (`hooks/useHeroScene.ts`) advances two clocks and hands them, the scene's seeded star field, the still it preloaded and the localized marquee to `paintHero` (`heroBackdrops/index.ts`), which calls the painter the theme picked: `paintSynthwave` for the 80s card (a sunset, a horizon grid), or `paintColony` for the 1970s one, which is the era's orbital-colony still laid full bleed with 65 stones tumbling across its sky, the same count as the 80s starfield. The painters are plain functions over a 2D context, not components: one canvas, one effect and one rAF loop, so a theme flip tears the loop down and starts the other painter from frame zero instead of putting two animations on one screen.

The 80s card is made of its era's still: the cityscape the shell wears as its ground, cover-cropped to the card with its own horizon on the card's, dimmed and then given the drifting stars and the marquee. Until that still decodes, or if it never does, the painter draws a banded sun over a horizon grid. The still replaces that fallback when it arrives, because art that already carries a sun, a skyline and a grid must not be given a second of each. The two compositions are the same shot, so the swap does not jump.

Every number a painter draws with is a literal beside the call that uses it, and only colour comes from the scene. `heroScenes.ts` holds `SYNTHWAVE_80S_CFG` and `RETRO70_CFG` (the palette, the drift counters, the marquee colour, each still's placement and two dim stops, and the 70s card's two measured circles (`porthole`, `planet`)), selected by `THEME_BY_ID[theme].heroScene`; the registry derives `HERO_SCENES` from its rows, so a theme cannot ship unpainted. It is also the one place that knows which artwork belongs to which scene: `sceneArt` names the file (the 80s cityscape, the 70s colony), each sitting in its own theme's folder , and the hook preloads what it names. A painter that imported an asset itself would put a path in two modules.

Three painter details are load-bearing. The sun's disc and its scanlines share a single clip path, so a scanline stroke cannot extend past the disc even though each stroke is wider than the disc near its top. The room's sky is clipped to an aperture of 74..646 × 30..230: the frame, the ledge and the press-start card are three separate bands, so no sky is spent where the card would hide it. And the 80s still is positioned by its **horizon**, not its centre: cover-cropped to the card it is 720×483, the art draws its ground's haze 62 per cent down, and putting that row on the card's horizon at y 260 is what keeps the skyline above the grid. The room's sheet is cached under the marquee *and* whether the still has decoded, because a sheet painted before the colony arrived would otherwise be reused forever and a cold load would show a window with no colony in it.

The 70s card's traffic is drawn *behind* its window frame, not over it. The still is a view out of the colony, so the cream metal around the view (the arch across the top corners, the beam that crosses it, the struts and the porthole's ring), is in front of the sky; a stone that sails across one reads as a scratch on the glass. `plateFrameMask` keys that metal off the still itself, once per scene, with three numbers: a pixel is frame when it is not bluer than it is red (the sky is), not more than 0.62 saturated (the planet's bands are 0.85) and not darker than 55/255 (its shadows are the floor). `paintColony` then draws the streaks and the stones into a layer of their own, cuts it with `destination-out` against that mask and composites the result, so both kinds of traffic stop at the frame's edge. The mask is keyed from the art rather than from a measured clip path, so a replacement still cannot leave an old outline behind, and `placePlate` is the one placement both the painter and the mask read. A card with no still decodes to a gradient sky with no frame, and draws its traffic straight onto it.

Two measured circles keep that traffic in the window. `RETRO70_CFG.porthole` is the still's own window: centre 633×453 of the 1264×848 art, radius 390, where the cream ring's inner edge closes it: and both the stones and the streaks are seeded outside that circle's rim and reseeded the moment they cross its far edge, so nothing ever drifts over the colony's terraces; before the still resolves there is no porthole, so the seeds enter at the card's edges and the first frame with a picture reseeds them (`trafficPlaced`). `RETRO70_CFG.planet` is the gas giant hung inside it (642×242, radius 141), and the mask is cleared over that disc: the planet is sky rather than frame: a stone in front of it is the one place traffic may cross something bright: and left in, the disc's own cream bands keyed as metal and cut a stone in half as it crossed. `plateCircle` does both conversions through `placePlate`, so a card that crops the still differently still puts them where the picture has them.

The press-start banner is the cabinet's only control. It is the one element in the arcade panel with a pointer cursor and the one with a click handler (`ARCADE_START_OVERLAY`, `pointer-events-auto`), and it is a little under half the screen wide (`w-[49.2%] max-w-[348px]`) so the attract mode behind it stays the picture; Space and Enter still launch from anywhere on the page through the window's own key handler. A click on the screen around it does nothing, because the screen is a picture of a cabinet rather than a button.

### Localized hero and canvas strings

The hero title, the greeting, the canvas marquee, the arena title, the press-start copy and the footer line all come from the locale sheets, so they follow the language selector:

| Element | Key | English value |
|---------|-----|---------------|
| Hero title | `homeExtended.brandTitle` | `RETRO LUDO '42` |
| Greeting | `home.greeting` | `Welcome, Squad Leader {{name}}` |
| Canvas marquee | `homeExtended.heroMarquee` | `[ ft_Transcendence // Team: Pace 24 ]` |
| Arena title | `homeExtended.arcadeArenaTitle` | `RETRO LUDO '42 // ARCADE ARENA` |
| Press-start title | `homeExtended.pressStartTitle` | `▶ PRESS TO START ◀` |
| Press-start subtitle | `homeExtended.pressStartSub` | `[ ENTER ARENA ]` |
| Footer line | `home.footerLegal` | `© 1942-2026 RETRO LUDO '42 // 42KL // ALL RIGHTS RESERVED // WEB AUDIO & CANV-ARCADE` |

The press-start copy is one pair of keys for both eras. The theme does not choose it, so `Home.tsx` has no theme branch for this copy.

French swaps the brand for `LUDO RÉTRO`, the marquee team word for `Équipe` and the greeting for
`Bienvenue, chef d'escouade {{name}}`. Malay uses `LUDO RETRO`, `Pasukan` and
`Selamat datang, Ketua Skuad {{name}}`.

The marquee text is held in a ref inside `useHeroScene`, so a language switch only swaps the text and the loop keeps running: the star field is not reshuffled. The theme is the loop's only dependency, so a theme flip restarts it.


---
---


## Logic Paths Summary

### Home Render Path
```
<Home />
  ├── useNotifications() → notifications, unreadCount, markRead, markAllRead
  ├── Fetch /api/friends + /api/friends/requests
  │   └── Friends → render the friends list with presence
  ├── Read onlineCount from the store → render the hero badge (no request)
  ├── Draw the arcade canvas (gradient, sun, stars, grid, marquee)
  └── Space/Enter or a click on the arcade panel → navigate('/gamelobby')
```


---
---


## Hero Badge Bar

The hero section shows a live site-wide badge with the number of **online players**. It has no request
of its own: the store's session socket receives `counts:online` on every connection edge, and the
gateway also hands a freshly connected socket the last number it pushed, so the badge paints as soon
as the socket registers.


---
---


## Dependencies

| Dependency | Purpose |
|-----------|---------|
| [`api.ts`](../../frontend/src/api.ts) | `getApi` for `/api/friends`, `/api/friends/requests` |
| [`store/store.tsx`](../../frontend/src/store/store.tsx) | `useApp` for user, settings and the badge's `onlineCount` (pushed over the session socket) |
| [`hooks/useNotifications.tsx`](../../frontend/src/hooks/useNotifications.tsx) | Real-time notification bell + toasts |
| [`router.tsx`](../../frontend/src/router.tsx) | `navigate` to `/gamelobby` and `/profile` |
| [`utils/audio/index.ts`](../../frontend/src/utils/audio/index.ts) | `retroAudio` sound effects |
| [`styles/tw.ts`](../../frontend/src/styles/tw.ts) | The hero, window and arcade class constants |
