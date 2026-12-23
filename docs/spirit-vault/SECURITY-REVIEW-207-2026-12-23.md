# Security review: #207 with #219, #220, #217 (Dec 23, 2026)

Fresh Claude review, read-only. Reviewed `codex/echo-consolidated` at df41321 (with #219 and #220
merged) plus #217 at a0cae94 merged locally. Tests were not run. Verdict: **ship after fixes.**

## Critical / High

None confirmed.

## Medium

**M1. The four-hour visit does not actually limit access.** `src/lib/spirit-vault/visit.server.ts:17-24`,
`src/app/v/[code]/route.ts:26-39`. The placemat QR is a plain URL with today's day code. Anyone
with the link and no cookie (a texted link, cleared cookies, a private window) gets a new
four-hour visit. The "expired today" block only applies when the old cookie is sent.

**M2. No rate limiting on guest credential endpoints.** No limiter exists in `src/` apart from 5 flight
sends per minute.
- `/v/<code>` (`route.ts:26`): the day code is 6 characters from a 32-symbol alphabet (about 1.07
  billion values) and is valid all day, so guessing at a few hundred requests per second gives a
  small but real daily chance of a hit.
- Membership redeem in `src/app/vault/actions.ts` is unlimited (codes are about 2^60, not
  guessable today).
- `/vault/visit/activity` allows unlimited writes per visit.

## Low

- **L1. Static Bluehost data file exposes internal fields and drafts.**
  `docs/spirit-vault/spirit-vault-data.js` still has about 89 `toastItemGuid`, 163
  `priceProvenance`, 259 `sourcingLimitations`, 222 `verificationStatus`, and 10 draft records.
  B8 only cleaned the hosted payload. No purchasing costs, discounts or tax were found.
- **L2. Bartender fence is a path filter; server actions are not tied to paths.**
  `src/middleware.ts:55`, `src/lib/access/bar-route-policy.ts:4-10`. A POST to an allowed path can
  invoke any server action by ID. Every `"use server"` file checked either requires a role list
  excluding BARTENDER or only touches the user's own data, so nothing is exploitable today. No
  test enforces it, and the fence depends on the Clerk session token exposing `metadata`.
- **L3. Guest-page fields render unescaped.** `spirit-vault-prototype.html:1104-1112`, `1137-1171`:
  `b.name`, `why`, `whyShort`, `dist.history`, timeline, facts, stats, `age`, `style`, `price` go
  into innerHTML raw. Repo data only today; stored XSS if any becomes admin-editable.
- **L4. Invite acceptance doesn't require a verified email for most roles.**
  `src/app/settings/access/actions.ts:167` checks only BARTENDER. Predates this PR.
- **L5. Unbounded visit rows.** Each valid `/v/<code>` request without a cookie inserts a
  VaultVisit row (`visit.server.ts:24`). Covered by M2.

## Promised fixes (AUDIT-FIX-DESIGN-2026-12-22)

| Item | Status |
|---|---|
| A1 bartender role | Done (enum, migration, barStaff/menuStaff split, queries exclude BARTENDER, fence table test, `handledBy`) |
| A1 extra hour | Removed in befdb21. Sean confirmed Dec 23: no extension |
| A2 placeholder chip | Done |
| A3 codes out of URLs | Done; unused `providedCode` remains in `resolveVaultAccess` |
| A4 Toast price sync | Lives in separate PR #216, not in #207 |
| A5 launch mode docs | Partial: preview flag and preview database not stated |
| B1 | Moot (visit codes removed) |
| B2, B3, B4, B6 | Present |
| B8 | Hosted payload only (see L1) |

## Checked and sound

Tenant scoping on queue, print, status, history, close, placemat, prep, guest flights, photos,
audience export, forgetVisit. Photo upload (origin check, custom header, 3 MB with length match,
JPEG-only with pixel limit, re-encoded to webp). Escaped inline payload. Cookies (httpOnly,
Secure, Lax, path-scoped; visit token stored only as a hash). No open redirects. Additive
migrations with RLS on new tables. Dev routes 404 in production. No new public env vars or
secrets.

## Dashboard items (Sean, Dec 23)

- Clerk session token already includes `"metadata": "{{user.public_metadata}}"`.
- Vercel: DATABASE_URL and DIRECT_URL for production are now Production-only; previews use a
  separate Supabase project with migrations applied.
