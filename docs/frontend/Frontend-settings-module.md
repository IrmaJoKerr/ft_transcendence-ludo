# Frontend Settings

This document describes where account settings and game preferences live.

## Table of Contents

- [Overview](#overview): Account settings and game preferences
- [Files](#files): Source file inventory
- [Key Types / Interfaces](#key-types--interfaces): Setting keys and defaults
- [Core Logic / Flow](#core-logic--flow): Where each setting is toggled
- [Dependencies](#dependencies): Internal and external dependencies


---
---


## Overview

There is **no dedicated settings page**: account settings are distributed across the surfaces that need them:

1. **Language selector**: the shared `LanguageSwitcher`: the `tabs` rendering in the `RetroNavbar` account popover, the `pill` rendering on the login card and on `LegalPage`. It switches between `en`, `ms` and `fr` via `setLang` from the store.
2. **2FA (two-factor authentication) toggle**: in the `ProfileEditModal` on the Profile page; saves through the profile update request (`PATCH /api/auth/profile` with `twoFactorEnabled`).
3. **Sign out**: in the `RetroNavbar` account popover; calls `POST /api/auth/logout`, then navigates to `/login`.
4. **Game preference toggles** (sound, music, auto-roll, fast animations, move hints, friend invites, weekly recap) use `SETTING_DEFAULTS` from `store/types.ts`; no dedicated settings page exposes them.

Settings live in two places: the account popover in `RetroNavbar` (language and sign out) and the Profile page's edit modal (the 2FA toggle). The profile update is the only writer for the 2FA preference; `GET /api/auth/profile` and `/api/auth/me` carry `twoFactorEnabled`.


---
---


## Files

| File | Role |
|------|------|
| [`src/components/RetroNavbar/`](../../frontend/src/components/RetroNavbar/index.ts) | Account popover: language selector and sign out |
| [`src/components/ProfileEditModal/`](../../frontend/src/components/ProfileEditModal/index.ts) | 2FA on/off toggle (saved with the profile update) |
| [`src/pages/Profile/`](../../frontend/src/pages/Profile/index.ts) | Opens the edit modal on the Profile page |
| [`src/store/`](../../frontend/src/store/index.ts) | `lang` / `setLang`, `SETTING_DEFAULTS`, `logout` |


---
---


## Key Types / Interfaces

### SETTING_DEFAULTS

```typescript
export const SETTING_DEFAULTS: Record<string, boolean> = {
  '0-0': true,   // Sound effects
  '0-1': true,   // Music
  '1-0': true,   // Auto-roll
  '1-1': false,  // Fast animations
  '1-2': true,   // Move hints
  '2-0': true,   // Friend invites
  '2-1': false,  // Weekly recap
}
```

### Setting State

```typescript
settings: Record<string, boolean>  // Stored values; anything missing uses SETTING_DEFAULTS
```


---
---


## Core Logic / Flow

```mermaid
sequenceDiagram
    participant User
    participant Navbar as RetroNavbar.tsx
    participant Store as store/store.tsx
    participant API as Backend API

    User->>Navbar: Open account popover
    User->>Navbar: Pick language
    Navbar->>Store: setLang(lang)
    Store->>Store: i18next.changeLanguage + persist 'lr.lang'
    User->>Navbar: Sign out
    Navbar->>API: POST /api/auth/logout
    Navbar->>Store: logout() clears session
    Store-->>User: navigate('/login')
```

Game preference toggles are read with a fallback:

```typescript
(key: string) => (key in settings ? settings[key] : (SETTING_DEFAULTS[key] ?? false))
```


---
---


## Dependencies

| Dependency | Purpose |
|-----------|---------|
| [`store/store.tsx`](../../frontend/src/store/store.tsx) | `useApp` for `user`, `lang`, `setLang`, `settings`, `logout` |
| [`i18n.ts`](../../frontend/src/i18n.ts) | `changeLanguage` on switch |
| [`api.ts`](../../frontend/src/api.ts) | `postApi` for `/api/auth/logout` |
| [`router.tsx`](../../frontend/src/router.tsx) | `navigate('/login')` after sign out |
