# Frontend Auth Pages (Login and Signup)

This document describes the login and signup pages, their validation and their OAuth handoff.

## Table of Contents

- [Overview](#overview): Login and signup forms with OAuth integration and 2FA
- [Files](#files): Source file inventory
- [Key Types / Interfaces](#key-types--interfaces): Form state and validation shapes
- [Core Logic / Flow](#core-logic--flow): Mermaid sequence diagrams for login and signup flows
- [Logic Paths Summary](#logic-paths-summary): Decision trees for form submission
- [Dependencies](#dependencies): Internal and external dependencies


---
---


## Overview

These pages are the entry point to the app. They are:

1. **Login**: identifier (username or email), password, OAuth (Open Authorization) buttons, and two-factor authentication (2FA) support. It also shows one-shot notices carried in the query string (`verified`, `reset`, `error`) that arrive from email links and OAuth callbacks.
2. **Signup**: username, email and password fields, a confirm-password field that must match, and a terms tick that must be checked before the form submits. Its link opens the legal popup. On success the form is replaced by a "check your inbox" confirmation screen, which also shows the username assigned to the new account.

Both pages use the `RetroAuthLayout` container and share the same styling: the retro/cyber theme and the provider buttons.

Login also carries the **Play as guest** button, which opens `/guest`: a stripped PvE setup with no session, no account and nothing saved. The guest path is documented in [`../Guest-mode.md`](../Guest-mode.md).

Login shows the brand title and the tagline from `authExtra.brandTitle` and `authExtra.brandTagline`, so its header follows the selected language. The other auth pages keep their own headings.

Login also carries the EN / MS / FR switch pinned inside the card's top-right corner, in the same segmented form as the legal pages. It is the shared `LanguageSwitcher` (`value` + `onChange`), wired to the store's `lang` / `setLang`, so the choice is persisted to `lr.lang` before an account exists and the whole form re-renders in place. `RetroAuthLayout` takes it through its optional `topRight` slot, which places the control 12px from the card's top and right edges: close enough to read as part of the box, with a clear margin from its 22px corner radius and its border. The other auth pages do not offer it: a player who needs another language picks one here first, and the choice carries into signup.


---
---


## Files

| File | Role |
|------|------|
| [`src/pages/Login.tsx`](../../frontend/src/pages/Login.tsx) | Login form: identifier, password, OAuth buttons, 2FA redirect |
| [`src/pages/Signup.tsx`](../../frontend/src/pages/Signup.tsx) | Signup form: username, email, password, confirm password |
| [`src/pages/TwoFactor.tsx`](../../frontend/src/pages/TwoFactor.tsx) | 2FA code entry |
| [`src/pages/ForgotPassword.tsx`](../../frontend/src/pages/ForgotPassword.tsx) | Password reset: step 1 (request link) |
| [`src/pages/ResetPassword.tsx`](../../frontend/src/pages/ResetPassword.tsx) | Password reset: step 2 (set new password) |
| [`src/components/RetroAuthLayout.tsx`](../../frontend/src/components/RetroAuthLayout.tsx) | Layout wrapper: notice strip, centred card, optional `tag` chip and optional `topRight` slot (the login language switch); also exports `NeonCheck`, the terms-tick glyph |
| [`src/components/LanguageSwitcher.tsx`](../../frontend/src/components/LanguageSwitcher.tsx) | Segmented EN/MS/FR switch (`value` + `onChange`), shared by Login and the legal pages |
| [`src/components/OAuthButtons.tsx`](../../frontend/src/components/OAuthButtons.tsx) | 42, GitHub, Google provider buttons |
| [`src/components/PasswordInfo.tsx`](../../frontend/src/components/PasswordInfo.tsx) | "i" badge beside a new-password label; explains the policy on hover and keyboard focus |
| [`src/components/FieldError.tsx`](../../frontend/src/components/FieldError.tsx) | Inline error slot for one field: reserves two lines on desktop (three or four as the card narrows), `role="alert"`, `id` for `aria-describedby`, empty until submit |
| [`src/validatePassword.ts`](../../frontend/src/validatePassword.ts) | Client-side password-policy check (`passwordMeetsPolicy`) |
| [`src/validateEmail.ts`](../../frontend/src/validateEmail.ts) | Loose client-side email-format check (`isValidEmail`) |


---
---


## Key Types / Interfaces

### Login Form State

```typescript
const [identifier, setIdentifier] = useState('')
const [password, setPassword] = useState('')
const [error, setError] = useState<string | null>(null)
const [submitting, setSubmitting] = useState(false)
const [notVerified, setNotVerified] = useState(false)     // shows the resend-verification link
const [resendNotice, setResendNotice] = useState<string | null>(null)
const [resending, setResending] = useState(false)
```

### Signup Form State

```typescript
const [username, setUsername] = useState('')
const [email, setEmail] = useState('')
const [password, setPassword] = useState('')
const [confirm, setConfirm] = useState('')
type FieldMessage = 'passwordInfo.error' | 'auth.passwordMismatch' | null
const [passwordFieldError, setPasswordFieldError] = useState<FieldMessage>(null)
const [confirmFieldError, setConfirmFieldError] = useState<FieldMessage>(null)
const [error, setError] = useState<string | null>(null)
const [submitting, setSubmitting] = useState(false)
const [agreed, setAgreed] = useState(false)
const [legalOpen, setLegalOpen] = useState(false)
```

### Validation Rules

| Field | Rule |
|-------|------|
| Username | Required. The backend enforces 3-20 chars, alphanumeric + underscore only; the signup form does not validate it client-side. |
| Email | Required, valid email format (`isValidEmail`, a loose mirror of the backend `@IsEmail()`; used for verification and 2FA) |
| Password | Required, 12-72 chars, must contain uppercase, lowercase, number, and special character (`passwordMeetsPolicy`) |
| Confirm | Must match password |
| Agree | Must be ticked before the form submits; its link opens the legal popup |

Policy and confirmation failures are per-field: `FieldError` renders them under the password and confirm inputs using `passwordInfo.error` and `auth.passwordMismatch`, filled only on submit and cleared as soon as that field is edited. The state holds the locale *key*, not the translated sentence, so switching language re-renders a live error instead of leaving the previous language on screen. Each input also carries `aria-invalid` and `aria-describedby` pointing at its slot, and the password pair is stacked full width (not two half-width columns) so the reserved slot fits the longest localized message. The form-level `error` stays for email-format, terms and backend errors.


---
---


## Core Logic / Flow

### 1. Login Flow

Sequence of steps when a user logs in, with or without 2FA.
```mermaid
sequenceDiagram
    participant User
    participant Login as Login page
    participant Store as App state
    participant API as Backend

    User->>Login: Type username/email + password, press Log in
    Login->>Store: Call login()
    Store->>API: POST /api/auth/login
    alt 2FA off
        API-->>Store: logged in (user info)
        Store->>Store: Save the user
        Login->>Login: Go to the home page
    else 2FA on
        API-->>Store: "need a code" (pendingToken)
        Login->>Login: Go to the "enter code" page
    else Address not verified
        API-->>Store: notice (address not verified)
        Login->>Login: Show the message and stay on the page
    else Wrong details
        API-->>Store: error
        Login->>Login: Show the error message
    end
```

### 2. Signup Flow

Sequence of steps when a user creates an account. The backend sends a verification email and returns no session; the page then swaps the form for a confirmation screen.
```mermaid
sequenceDiagram
    participant User
    participant Signup as Sign-up page
    participant Store as App state
    participant API as Backend

    User->>Signup: Type username, email, password + confirm, tick the terms box
    Signup->>Signup: Check the password rule, the two passwords and the terms box
    alt Rule broken, passwords don't match, or the box is unticked
        Signup->>Signup: Show the message
    else They are accepted
        Signup->>Store: Call register()
        Store->>API: POST /api/auth/register
        alt Account created
            API-->>Store: "check your email"
            Signup->>Signup: Show the "check your inbox" screen
        else Error (for example, username taken)
            API-->>Store: error
            Signup->>Signup: Show the error
        end
    end
```

### 3. OAuth Flow

Sequence of steps when a user clicks a provider button.
```mermaid
sequenceDiagram
    participant User
    participant Login as Login page
    participant API as Backend
    participant Google

    User->>Login: Click "Continue with Google/GitHub/42"
    Login->>API: Send me to the OAuth login
    API->>Google: Ask Google "who is this?"
    Google-->>API: back with the verified email
    API->>API: Log the user in (create account if new)
    API-->>Login: Redirect back
    Login->>Login: Load home page (or the 2FA code page)
```


---
---


## Logic Paths Summary

### Login Path
```
onSubmit(e)
  ├── e.preventDefault()
  ├── If submitting → return
  ├── login(identifier, password)
  │   ├── POST /api/auth/login
  │   │   ├── 200 + twoFactorRequired=false → setUser(user), return {}
  │   │   ├── 200 + twoFactorRequired=true → return { pendingToken }
  │   │   ├── 200 + code=AUTH_EMAIL_NOT_VERIFIED → return { error, notVerified: true }
  │   │   └── error → return { error }
  ├── setNotVerified(!!result.notVerified)   (unlocks the "resend verification" link)
  ├── If result.error → setError(message)
  ├── Else if result.pendingToken → navigate('/2fa?token=' + result.pendingToken)
  ├── Else → navigate('/home')  (2FA off: the session already exists)
  └── setSubmitting(false)
```

### Signup Path
```
onSubmit(e)
  ├── e.preventDefault()
  ├── If submitting → return
  ├── If !isValidEmail(email) → setError(the email-format message); return
  ├── policyOk = passwordMeetsPolicy(password); setPasswordFieldError(policyOk ? null : 'passwordInfo.error')
  ├── matchOk = password === confirm; setConfirmFieldError(matchOk ? null : 'auth.passwordMismatch')
  ├── If !policyOk or !matchOk → return  (each message sits under its own input)
  ├── If !agreed → setError(the terms message); return
  ├── register(username, password, email)
  │   ├── POST /api/auth/register
  │   │   ├── 200 → setAssigned(result.username); setSent(true) (the form is replaced by the "check your inbox" screen, which also shows the assigned username; no session is created)
  │   │   └── error → setError(message)
  └── setSubmitting(false)
```

### OAuth Path
```
onClick provider button
  └── window.location.href = '/api/auth/{provider}'
       └── The backend handles the full OAuth redirect
```


---
---


## Dependencies

| Dependency | Purpose |
|-----------|---------|
| [`store/store.tsx`](../../frontend/src/store/store.tsx) | `useApp()` for login/register/resendVerification actions; `login` returns `{ error?, pendingToken?, notVerified? }` |
| [`router.tsx`](../../frontend/src/router.tsx) | `navigate` for post-auth redirect |
| [`styles/tw.ts`](../../frontend/src/styles/tw.ts) | `RETRO_AUTH_*` class constants (title, input, label, button, error, link) |
| `validatePassword.ts` / `validateEmail.ts` | Client-side mirrors of the backend password policy and `@IsEmail()` rule |
| [`RetroAuthLayout.tsx`](../../frontend/src/components/RetroAuthLayout.tsx) | Retro-styled centered card container (`tag` + `children`), and `NeonCheck`: the glyph that shows the terms tick |
| [`LegalModal.tsx`](../../frontend/src/components/LegalModal.tsx) | The legal popup the terms link opens: Terms of Service and Privacy Policy, with tabs and language buttons |
| [`OAuthButtons.tsx`](../../frontend/src/components/OAuthButtons.tsx) | Provider button row |
