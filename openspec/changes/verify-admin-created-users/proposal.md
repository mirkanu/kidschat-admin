# Proposal: admin-created accounts are verified and usable immediately

## Why

The admin panel creates child and parent accounts directly in Mongo, with
`emailVerified: false`. LibreChat is deployed on the Hetzner VPS **without an
email provider** — `checkEmailConfig()` returns false — so:

- there is no mail transport, so the "Resend Email" button on the LibreChat
  login page has nothing to send with;
- LibreChat's local login strategy rejects the account with "Email not
  verified" before it even checks the password;
- the account is unusable, and no email will ever arrive to fix it.

Reproduced live on 2026-12-15 with `felicitykuhs@icloud.com`: created through
the admin panel, verification email never arrived, LibreChat refused the
account.

Accounts created by a parent through the admin panel are already trusted. The
verification round trip is impossible here and unnecessary.

## What changes

`POST /api/users` (the admin panel's account-creation route):

1. writes `emailVerified: true` and `provider: "local"` — the shape every
   working account in the `users` collection already has;
2. provisions the account so it works straight away, via a new
   `src/lib/user-provisioning.ts`:
   - a child gets their daily budget topped up (the same `$max` top-up the
     midnight cron performs) plus the `balance_state` record, so they can
     chat today rather than at 00:00 UTC;
   - a child gets read/use access to the six presets, mirroring the grants
     the existing children hold;
   - a parent gets the flat admin budget ceiling.

## Impact

- No user data is migrated or deleted.
- Accounts created before this change are untouched.
- Provisioning failures do not lose the account: the user document is written
  first, and provisioning is best-effort afterwards.
