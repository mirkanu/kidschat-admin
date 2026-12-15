# Tasks

## 1. Create accounts verified

- [x] 1.1 `POST /api/users` writes `emailVerified: true` and `provider: "local"`
- [x] 1.2 New `src/lib/user-provisioning.ts` holds the provisioning logic

## 2. Provision the account

- [x] 2.1 `balance_state` document created for a new child
- [x] 2.2 Daily budget topped up for a new child (the cron’s `$max` top-up)
- [x] 2.3 Flat admin ceiling applied to a new parent
- [x] 2.4 Read/use ACL entries granted for the six presets, with the
      `agent_viewer` access role
- [x] 2.5 Granting is idempotent — no duplicate ACL rows

## 3. Test

- [x] 3.1 `tests/api/users-route.test.ts` covers the verified flag, the
      provider, child provisioning, parent provisioning, duplicate-email
      rejection, and survival of a provisioning failure
- [x] 3.2 `npm test` — the new suite passes; the 10 pre-existing failures in
      `rate-limits.test.ts` and `budget.test.ts` are unchanged by this change
- [x] 3.3 `npm run build` succeeds

## 4. Deploy

- [x] 4.1 Merge to `master` (which is what the VPS build uses)
- [x] 4.2 Rebuild and restart `kidai-admin` on the Hetzner VPS
- [x] 4.3 Verify a newly created account can sign in to LibreChat
