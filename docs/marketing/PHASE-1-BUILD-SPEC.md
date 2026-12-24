# Marketing phase 1: build spec (2026-12-22)

For Codex, after PR #207 merges. Branch `codex/marketing-phase-1` off `main`, its own PR
into `main`, then a fresh Claude review before release. Plan and decisions:
`docs/marketing/MARKETING-DASHBOARD-PLAN.md`.

**Sean, Dec 22:** Mailchimp stays OFF until it is set up fully. This phase builds
everything that does not need Mailchimp, plus the Mailchimp sync behind a flag that
defaults to off. No marketing email goes to a guest in this phase. The one exception is the
transactional email-confirmation link (§2), sent through Resend, which the app already
uses (`src/lib/email/`). It carries no offer or promotion.

## Scope

1. Guest contact list inside OutFront (per restaurant, consent recorded).
2. Night-of check-in QR sign-up page, with optional birthday and anniversary.
3. Tags and interest groups stored in OutFront.
4. Slow-night flag on the marketing dashboard (read-only, no drafting yet).
5. `MARKETING` role and the `/marketing` module shell.
6. Mailchimp sync job, built and tested, disabled by `MARKETING_MAILCHIMP_SYNC_ENABLED`
   (default false).

Out of scope: Claude-drafted campaigns, flows, sending, texting, holdout results,
Echo's Passport.

## 1. Data model (one migration; Sean runs it)

`GuestProfile` is global (Clerk-keyed, no restaurant). Marketing contacts are per
restaurant, so add:

```
model MarketingContact {
  id              String   @id @default(cuid())
  restaurantId    String
  email           String            // lowercased, trimmed
  firstName       String?
  birthdayMonth   Int?              // 1-12, no year collected
  birthdayDay     Int?              // 1-31
  anniversaryMonth Int?
  anniversaryDay   Int?
  marketingOptIn  Boolean  @default(false)
  optInAt         DateTime?
  optInSource     String?           // "checkin-qr" | "vault" | "ticket" | "guestbook-csv"
  unsubscribedAt  DateTime?         // never cleared by any import or sync
  welcomePending  Boolean           @default(false) // Guestbook import; Mailchimp welcome flow sends once
  suppressionSyncedAt DateTime?     // set when Mailchimp confirms the unsubscribe
  suppressionAudienceId String?     // audience that acknowledgment belongs to
  guestProfileId  String?           // link when the guest also has a Vault account
  interests       String[]          // group keys the guest chose
  tags            String[]          // keys we apply (see §3)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  checkIns        MarketingCheckIn[]
  @@unique([restaurantId, email])
  @@unique([restaurantId, id])      // target of the check-in composite key
  @@index([restaurantId])
}

model MarketingCheckIn {            // visit history for `regular` / `lapsed-60`
  id           String   @id @default(cuid())
  restaurantId String
  contactId    String
  source       String             // "checkin-qr" | "vault-visit" | "ticket"
  nightKey     String?
  occurredAt   DateTime @default(now())
  contact      MarketingContact @relation(fields: [restaurantId, contactId], references: [restaurantId, id])
  @@index([restaurantId, contactId, occurredAt])
}
```

Every check-in, Vault visit and ticket by a guest whose `MarketingContact` is
`marketingOptIn && unsubscribedAt == null && emailVerifiedAt != null` writes a `MarketingCheckIn` row (tenant-scoped, timestamped). Guests
without an opted-in contact get no marketing history at all. Visit-based tags are computed only from these rows.

Validate month/day pairs together (both or neither; Feb 29 allowed). No year, ever.

## 2. Check-in QR sign-up

- Public page `/join/[restaurantSlug]?night=<key>` (e.g. `burger-night`). Mobile-first,
  no login. Fields: email (required), first name, interests (checkboxes), birthday
  (optional month + day), anniversary (optional month + day), and an **unticked**
  opt-in checkbox with plain wording ("Email me about events and new bottles. Unsubscribe
  anytime."). Without the opt-in ticked, no row is created.
- Server action: rate-limited per IP, honeypot field. It only stores a pending submission
  and sends that submission's confirmation link; it never writes to the contact, a
  `MarketingCheckIn`, tags or interests, even for an already verified contact. On
  redemption, the change applies, never clears `unsubscribedAt`, and never lowers consent.
  The pending submission keeps its original timestamp, and the confirmed `MarketingCheckIn`
  uses it as `occurredAt`, so a late click never moves the visit date.
- **Email must be confirmed.** A public form can't prove the address is the guest's. Each
  new contact gets `emailVerifiedAt = null` and a one-time confirmation link (signed,
  single-use, 7-day expiry). Until it is clicked: no Mailchimp sync, no tags, and its
  check-ins don't count toward `regular` / `lapsed-60`. Vault contacts whose Clerk email
  is verified start confirmed. Add `emailVerifiedAt DateTime?` to `MarketingContact`.
- No public QR submission, first or repeat, changes a contact directly. Its interests,
  night tag and check-in are held as a pending change and applied only when the guest
  clicks the confirmation link sent to that address. A pending
  public submission is applied only by redeeming its own link; verification from another
  source (Guestbook import, Vault) never activates it.
- Night keys come from a restaurant-owned list in `ModuleConfig.settings`
  (`marketing.nights`), not free text from the URL. Unknown key: page works, no tag.
- Printable table card with the QR at `/marketing/checkin-card` (MARKETING or owner).
- Vault sign-up (visit accounts, #207 A1 pattern): add the same optional birthday and
  anniversary fields and the opt-in checkbox; on opt-in, upsert a `MarketingContact`
  with `optInSource = "vault"` and `guestProfileId` set.

## 3. Tags and interests

- Interest group keys (guest chooses): `whiskey-dinners`, `burger-night`,
  `flight-nights`, `new-bottles`, `wine`, `events`, plus brand groups `auger-brewing`,
  `echos-reserve`, `makers-house` (one restaurant; brands are groups, not tenants). Stored in settings so Sean can rename
  labels without a deploy.
- Tag keys (we apply): night tags from check-in, `flight-taker`, `vault-member`,
  `bourbon-fan`, `rye-fan` from Vault activity (favorites or flights in that category,
  threshold 2+), `regular` and `lapsed-60` only from sources with a visit date
  (check-ins, tickets, Vault visits). Toast gives no dine-in identity; do not infer.
- Vault-derived tags count only activity at the contact's own restaurant (`GuestProfile`
  is global; filter favorites, flights and visits by `restaurantId`).
- Nightly Inngest job recomputes derived tags. Deterministic, no AI.

## 4. Slow-night flag

- Card on `/marketing`: the next 14 days. Data: daily earned sales from the existing
  ledger/Toast read (ledger first, legacy fallback, per CLAUDE.md).
  - **Forecast** for a day = median earned sales of the open same-weekdays inside the
    same 8-week lookback as the baseline (closed days excluded, no reaching back further).
    **Built and merged in PR #218** (`src/lib/modules/slow-nights.ts`, page
    `/modules/slow-nights`); phase 1 reuses the
    calculation on `/marketing` through a restricted projection: MARKETING users see only
    flagged dates and history status, never dollar amounts (forecast, baseline or gap).
  - **Baseline** = mean daily earned sales over the same 8 weeks (open days only).
  - Flag a day when forecast is 15%+ and $750+ below baseline. Label it "forecast from
    the last 8 [weekday]s" so the manager sees the basis.
  - Fewer than 4 same-weekday data points: show "not enough history", no flag.
  Reuse `src/lib/dashboard/signals.ts` patterns; honest degradation when history is thin.
- Show the flagged day plus how many opted-in contacts match each interest group.
  No drafting, no send button in this phase.

## 5. Role and module

- Add `MARKETING` to `UserRole`; it can open `/marketing` only (no financials, settings,
  Vault admin). OPERATOR keeps full access. Register the module in `src/lib/modules.ts`.
- `/marketing` pages: dashboard (slow-night card, contact counts by group and tag),
  contacts list (search, CSV export of `marketingOptIn && unsubscribedAt == null && emailVerifiedAt != null` only),
  check-in card.
- Guest emails render only on server pages for signed-in MARKETING/OPERATOR users.

## 6. Mailchimp sync (built, off)

- Inngest job upserts only contacts that are `marketingOptIn && unsubscribedAt == null &&
  emailVerifiedAt != null` to the Mailchimp audience
  with merge fields (FNAME, BIRTHDAY MM/DD, ANNIV MM/DD), interests as groups, tags as
  tags. Pulls Mailchimp unsubscribes back first and sets `unsubscribedAt`. An
  unsubscribed address with no OutFront contact is stored as a suppressed contact for that
  restaurant (no opt-in), including during an audience switch's final pull, so no later
  import or QR confirmation can subscribe it.
- **First sync to a newly confirmed audience replays every suppression**: all contacts
  with `unsubscribedAt` set, regardless of date, are pushed as `unsubscribed` before any
  upsert. Later syncs push every contact whose suppression isn't yet acknowledged: each
  contact carries `suppressionSyncedAt` plus `suppressionAudienceId`, set only after that
  audience confirms the member is `unsubscribed`, and cleared whenever `unsubscribedAt` is
  set. An acknowledgment for a different audience counts as not acknowledged. No
  subscriber upsert runs for an audience until every suppression is acknowledged for it. No timestamp watermark, so
  an opt-out committed mid-run is simply picked up next run. Pushes are idempotent.
- **Unsubscribes go out first.** Before any upsert, every contact with `unsubscribedAt`
  set since the last sync (including Guestbook CSV opt-outs and suppressed addresses) is
  set to `unsubscribed` in Mailchimp. Upserts never resubscribe a Mailchimp
  `unsubscribed` member.
- **One audience per restaurant.** The audience ID lives in that restaurant's
  `ModuleConfig.settings` (`marketing.mailchimpAudienceId`), never a global env var. A
  restaurant with no audience ID is skipped (fail closed); no request mixes tenants.
  The audience ID is unique across restaurants: saving one already assigned to another
  restaurant is rejected, and the sync re-checks and skips any duplicate before sending.
- **Each restaurant brings its own Mailchimp account.** The Mailchimp API key is stored
  per restaurant (encrypted with `ENCRYPTION_KEY`, OPERATOR-only to set), not one global
  key, so a restaurant can only ever see and sync to audiences in its own account.
- **Switching audiences pulls the old one first.** Before a new audience is activated,
  OutFront pulls every unsubscribe from the outgoing audience and records it. If that pull
  fails, the switch is blocked.
  Disconnecting is a switch too: an audience can't be disconnected until its final
  unsubscribe pull succeeds, so disconnect-then-reconnect can't skip the pull.
- **An audience is bound to one restaurant for good.** The first restaurant to confirm
  an audience ID owns it (`MarketingAudienceBinding`, unique on audience ID, never
  deleted). Disconnecting doesn't free it; another restaurant can't connect it.
- **Ownership is verified, not assumed.** Only OPERATOR can set the audience ID. On save,
  OutFront reads the audience from Mailchimp and shows its name and member count; the
  owner confirms it. OutFront stores the confirmed audience name and `web_id`, and the
  sync aborts for that restaurant if either no longer matches. Changing the audience ID
  clears the confirmation and needs a fresh owner confirm before any sync.
- Guarded by `MARKETING_MAILCHIMP_SYNC_ENABLED` (default false) plus the restaurant's own API key and
  audience ID. When off, the job logs what it would send (counts only) and exits.
- Toast Guestbook CSV import: script `scripts/import-guestbook-csv.ts --restaurant=<id>`
  (required, validated against the database), dry run by default, Sean runs it. Every
  lookup and write is scoped to that restaurant. It applies the export's unsubscribed rows first: matching contacts get `unsubscribedAt`, and
  unmatched addresses are stored as suppressed (an unsubscribed contact row with no
  opt-in) so they can never import as subscribed. If the same address is both
  unsubscribed and subscribed in one file, unsubscribed wins. Subscribed rows that are new
  import with `optInSource = "guestbook-csv"` and `emailVerifiedAt` set to the import time: Toast's own opt-in
  (receipt, online order, loyalty) is trusted (Sean, Dec 23). The welcome email (one-click
  unsubscribe, interest choices) is deferred to Mailchimp's welcome flow when Mailchimp is
  turned on; this phase sends nothing. The import marks each new contact
  `welcomePending` so the flow sends it exactly once. An existing contact with
  `emailVerifiedAt == null` gets it set to the import time; nothing else changes:
  `unsubscribedAt` is never cleared and a pending QR submission stays pending. Re-importing
  the same file changes nothing. Only rows marked subscribed import.

## Tests (Vitest, colocated)

- Opt-in unchecked creates nothing; unsubscribed contact is never re-subscribed by
  check-in, Vault or CSV import.
- Month/day validation (pairs, ranges, Feb 29).
- Unknown night key adds no tag; known key adds it once.
- MARKETING role is denied every non-marketing route.
- Slow-night flag: thresholds, thin-history degradation.
- The `/marketing` slow-night card never sends a dollar figure to a MARKETING user.
- Subscribe/upsert payload never includes a contact with `emailVerifiedAt == null`.
- Suppression pushes are separate: unsubscribed or suppressed addresses are sent as
  `unsubscribed` whether or not they were ever verified.
- Guestbook-subscribed rows import as confirmed and marked `welcomePending`; re-import
  never re-marks a contact already welcomed.
- A check-in by an unconfirmed contact adds no tags and isn't counted as a visit.
- Contact with no confirmed email: never subscribed in Mailchimp, no tags, check-ins not counted, not in CSV export.
- A public submission for an existing contact changes nothing until confirmed.
- A verified Vault sign-up for the same address does not activate a pending QR
  submission; only that submission's own link does. A Guestbook import of the same address
  sets the contact's `emailVerifiedAt` if null, leaves that pending QR submission pending,
  and never clears `unsubscribedAt`.
- A repeat QR submission for a verified contact changes nothing until its own link is redeemed.
- A Mailchimp unsubscribe for an unknown address creates a suppressed contact; a later Guestbook import of it stays unsubscribed.
- A Guestbook import sends no email in this phase; new contacts are marked `welcomePending`.
- An audience switch is blocked when the final unsubscribe pull from the old audience fails.
- Disconnect then connect a new audience: the disconnect is blocked until the old audience's unsubscribes are pulled.
- An audience once confirmed by restaurant A is rejected for restaurant B, even after A
  disconnects.
- Restaurant A's key can't reach restaurant B's audience; no global Mailchimp key is read.
- Audience ID change: sync blocked until the owner re-confirms; name/web_id mismatch
  aborts that restaurant's sync.
- Sync: disabled flag sends nothing; subscribe payload excludes non-opted-in and unsubscribed;
  a restaurant without an audience ID is skipped; no request carries two restaurants.
- CSV export excludes unsubscribed contacts even when `marketingOptIn` is true.
- `regular` / `lapsed-60` come only from `MarketingCheckIn` rows; a visit by a guest with
  no opted-in contact writes nothing.
- Duplicate audience ID across restaurants is rejected on save and skipped by the sync.
- Guestbook import: an unsubscribed row unsubscribes an existing contact before any
  subscribed rows import; an unknown unsubscribed address is suppressed and a later
  subscribed row for it is skipped; conflicting rows in one file resolve to unsubscribed.
- A check-in by an unsubscribed contact records nothing and adds no tags.
- Switching to a new audience replays all historical unsubscribes before the first upsert.
- After switching audiences, a partly failed suppression replay is retried next run and
  no upsert runs until it completes.
- An opt-out committed while a sync is running is sent by the next run; a failed push
  leaves `suppressionSyncedAt` empty so it retries.
- Sync: a Guestbook CSV opt-out marks the existing Mailchimp member unsubscribed before
  any upsert runs.
- Vault activity at restaurant B never tags the same guest's contact at restaurant A.
- A `MarketingCheckIn` whose contact belongs to another restaurant is rejected by the
  composite key.
- Guestbook import: the same email in two restaurants stays two contacts; an
  unsubscribe in one restaurant's file never touches the other.
- Forecast: median of 8 same-weekdays; under 4 points gives no flag.

## Done when

CI green, migration documented with Sean's run line, check-in page works on a phone,
slow-night card shows on `/marketing`, and the sync is proven off.
