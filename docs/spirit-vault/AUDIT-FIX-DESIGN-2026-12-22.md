# Spirit Vault: audit fixes, design and Codex handoff (2026-12-22)

Source: independent read-only audit of PR #207 at `ed14354` (Claude Fable 5.2, Dec 21).
Claude checked the top findings in code. Workflow Sean set on Dec 22: **Claude designs,
Codex builds, then a fresh Claude audit reviews before release.** Nothing here is
merged, deployed, migrated or written to production without Sean's explicit yes.

Defaults marked **(Sean confirms)** are Claude's recommendation. Codex builds to the
default unless Sean has changed it in the PR thread.

---

## Part A: Must fix before the floor test

### A1. Bar-only staff login (security, highest priority)

**Problem.** The queue, today's code and the extra hour only open for `OPERATOR` /
`MANAGER` (`src/lib/access/roles.ts:4`, `menuStaff()` in
`src/lib/spirit-vault/printed-menu.server.ts`). Those roles also open the
financial dashboard, imports, bank sources, settings and the guest email export.
So a shared bar iPad would carry all of that.

**Design.**
- Add `BARTENDER` to `enum UserRole` (prisma migration; **Sean runs it**).
- Split access in `roles.ts`:
  - `SPIRIT_VAULT_BAR_ROLES = ["OPERATOR","MANAGER","BARTENDER"]` gives the queue
    (view, print, confirm, cancel, reprint, history), today's code page and the
    extra-hour form.
  - `SPIRIT_VAULT_STAFF_ROLES` stays `["OPERATOR","MANAGER"]` for bottle editing,
    flights admin, the printed menu, photos, membership and the audience export.
- `printed-menu.server.ts`: add `barStaff(restaurantId?)`, the same as
  `menuStaff()` but over `SPIRIT_VAULT_BAR_ROLES`. Use it in:
  - `src/app/admin/spirit-vault/queue/**` (page, actions, print, status routes)
  - `src/app/admin/spirit-vault/today/**`
  - `extendGuestVisit`

  Every other Spirit Vault admin route keeps `menuStaff()`.
- **Hard fence in middleware.** A signed-in user whose only role is `BARTENDER`
  may reach `/admin/spirit-vault/queue*`, `/admin/spirit-vault/today*`,
  `/vault*`, `/v/*` and the sign-in/out pages. Everything else is a redirect to
  `/admin/spirit-vault/queue` (GET), or a 403 for API and non-GET requests.
  Follow the `teamOnlyDestination()` pattern: a pure function plus a middleware
  test. Use a Clerk `publicMetadata.barOnly` claim, set when the bartender role
  is granted, so the middleware stays free of database lookups. Pages still
  enforce their own roles, as they do today.
- **Audit every page that lists roles.** `DASHBOARD_ROLES`, `ADJUSTMENT_ROLES`,
  `OPERATOR_ROLES` and any place that checks "has any role at this restaurant"
  must exclude `BARTENDER`. Grep for `userRestaurantRole.findFirst` calls that do
  not filter by role, and for "any membership" checks in onboarding.
- **Logins are per person (Sean decided, Dec 22).** Every bartender and every
  admin gets their own login, and Sean assigns each one and its role through the
  existing team invite (`BARTENDER`, `MANAGER` or `OPERATOR`). There are no
  shared accounts. The bar iPad is signed in by whoever is working, so queue
  prints, confirmations and extra hours record who did them.
  - Store the acting `userId` on print confirm, cancel and visit extension
    (existing fields where present; otherwise note any migration the design
    needs in the PR for Sean).
  - The team page lets Sean remove a person's access the same day they leave.
  - Make "Sign out" easy to reach on the queue page for shift change.
- **Tests.**
  - `BARTENDER` can read, print and confirm the queue, see today's code and
    extend a visit.
  - `BARTENDER` gets denied on every OutFront dashboard, settings, sources and
    import route, and on Vault bottle edit, flights admin, menu, photos,
    membership and audience.
  - The middleware fence has a table test.

### A2. "Availability pending" placeholder on guest bottle pages

**Problem.** `vault-payload.ts:239` sets the status chip to `"Availability pending"`
when an offer has no availability (260 of 265 today). The engine renders the chip
unfiltered (`spirit-vault-prototype.html:1052`). That breaks the CLAUDE.md
no-placeholder rule. "Currently Available" also overclaims, because availability
is the Vault's recorded status, not a bottle count.

**Design.**
- In `vault-payload.ts`, emit `rec.status = []` when `guestText(primary?.availability)`
  is empty. Never emit a placeholder string.
- In the engine, render the chip only when `status[0]?.t` is non-empty.
- Rename the positive value shown to guests to **"On the shelf"**. Keep the
  stored value as it is.
- **Test.** A payload with a null availability has no chip text. The engine
  renders no chip element for it.

### A3. Access codes in flight and photo URLs (security)

**Problem.** Only `/vault?k=` redirects. These still read `providedCode` from the URL:
- `src/app/vault/flights/page.tsx:47`
- `src/app/vault/flights/[id]/page.tsx:33`
- `src/app/vault/photo/route.ts:28`

The engine also still forwards `k` (`spirit-vault-prototype.html:894`). A shared
flight link can therefore carry access, and a flight sent from such a page gets a
403 because no cookie was set.

**Design.**
- Remove `providedCode` from all three. Access comes only from the cookie
  (`/v/<code>` sets it) or a member/visit session.
- If `k` is present on any `/vault*` path, 303 to `/v/<k>?to=<same path without k>`.
  `/v/[code]` already validates `to` as same-site. Put this in one shared helper,
  `redirectCodeOutOfUrl(url)`, called by `/vault`, the flights pages and the
  photo route. The photo route returns 403 without access; it never redirects
  an image.
- Delete the `k` forwarding lines in the engine.
- **Tests.**
  - Each of the three routes, given `?k=<valid>`: a redirect with no engine/page
    body, and the code never appears in any response body or `Location` except
    `/v/<code>`.
  - With the day gate on, a valid cookie and no `k`, `/vault` serves the
    engine. This test is missing today, per the audit.

### A4. Fixing the 98 live prices: a safe tool and an order

**Problem.** Production offers were imported Dec 12. Repo prices were aligned
to Toast Dec 14 (#204), but production was never refreshed. Guest flight quotes
use production prices, so a guest can be quoted a total Toast won't ring. The only
bulk tool is the full import, and its second-run rules are unsettled.

**Design: `scripts/spirit-vault-toast-price-sync.ts`** (follow the
`scripts/run-allocation-ledger.ts` style).
- **Dry run by default.**
  - Pull current Toast prices with `pullToastBottles()` (Toast is the source of
    truth, not the Dec 14 CSV).
  - Match production `VenueSpiritOffer` rows by `toastItemGuid`, for the
    configured restaurant only.
  - Print one table: bottle, pour label, Vault price, Toast price, difference.
  - Print separate lists for offers with no GUID, GUIDs not found in Toast, and
    Toast items with no offer.
  - Flag any match whose Toast pour size is not the offer's pour (the 1.5 oz
    button), and never change those automatically.
- **`--apply`** requires all of `--production`, `--expect=<n changed>` and
  `--confirm-target=<ref>` (same guard pattern as `import-spirit-vault.ts`).
  - It updates only `price`, plus `priceProvenance = "Toast <ISO date>"` if that
    field exists, on matched, flagged-clean offers.
  - It never touches availability, publication, knowledge fields or flights.
  - It runs in one transaction and prints a before/after summary.
- **Sean runs both.** The run line goes in the script header.
- **Order of operations,** written into `CONSOLIDATED-RELEASE.md`:
  1. Price sync: dry run, then Sean reviews, then apply.
  2. Build the three house flights in admin (they price from current offers;
     flights saved before step 1 go stale and block the menu).
  3. Print the spirits menu and confirm it.
  4. Floor test.
- **Tests.** Unit-test the diff and match logic with fixture rows:
  - a GUID match changes the price
  - a pour-size mismatch is flagged, not applied
  - an unmatched row is listed, not changed
  - `--apply` without the guards exits non-zero

### A5. Say which access mode ships

The four-hour visit and the extra hour exist only with
`SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED=true`, after the visit migration and Clerk
email setup. Without them, the preview runs day-code mode (all-day access).

**Design (docs only).** `CONSOLIDATED-RELEASE.md` states:
- the launch mode
- which preview environment has the flag on for testing
- whether preview shares the production database

**(Sean confirms: launch with visit accounts on.)**

---

## Part B: Small fixes, same PR

| # | Fix | Where | Design |
|---|---|---|---|
| B1 | Look-alike visit codes | `visit.ts` `visitRef`, `visit.server.ts` `extendVisit` | Keep the cuid suffix. On lookup, normalize input O→0 and I/L→1 (cuids are lowercase base36, so they never mean both). Display the code grouped as `ABC 123`. Test that the normalization matches. |
| B2 | Midnight cutoff | `day-code.ts` `venueDateKey` | Add `SPIRIT_VAULT_DAY_ROLLOVER_HOUR` (default **4**): the venue day starts at 4 am local time. Use it for day codes, visit `dayKey`, extension, and the queue's "today" view. Test 11:59 pm, 12:05 am and 3:59 am (same day) and 4:00 am (new day). **(Sean confirms 4 am.)** |
| B3 | Teaser promises a missing feature | `public-landing.ts` "Find your next pour" | Rewrite the copy to match what exists: "On every bottle page, see one that's a little lighter, one that's similar and one that's more adventurous." Building a taste quiz is a later item (C-list). |
| B4 | Old gate on flight pages | `VaultGate.tsx`; `vault/flights` pages | No-access flight routes 303 to `/vault` (with `?gate=` when relevant), so every no-access guest sees the one public page. Remove the dead-end copy. |
| B5 | Docs and tests that over-claim | `route.test.ts`, `CONSOLIDATED-RELEASE.md`, `ECHO-CUTOVER.md` | Rename the "unlocks with a valid ?k" test. Fix the queue path (`/admin/spirit-vault/queue`). Reconcile which migrations are applied (Sean reports `prisma migrate status`). Point `ECHO_PAGE_URL` at its final address (`/echo-reserve`, the target of the 301). |
| B6 | Countdown always on | `visit-engine.ts` | Show the countdown only in the last 30 minutes: "30 minutes left. Still here? Ask your bartender for another hour (code ABC 123)." Re-check the visit on `visibilitychange`/focus so an added hour shows without a refresh. |
| B7 | Text too small for a dark bar | engine CSS | 12 px minimum for any guest text, 44 px tap targets for chips and buttons. Check at 390×844 and 820×1180. |
| B8 | Internal fields in the guest page source | `vault-payload.ts:226-232` | Drop `toastItemGuid`, `priceProvenance`, `sourcingLimitations` and `verificationStatus` from the guest payload. Test that they are absent. |

---

## Part C: Stronger product and better experience (after release; not this PR)

1. **Multi-venue.**
   - Serve `/vault/<venue>`.
   - Store the tenant, day secret, time zone, public URL, venue page URL, copy and
     signature in `ModuleConfig`.
   - Today these are hard-coded: `PUBLIC_VAULT_URL`, `ECHO_PAGE_URL`, the copy,
     and the "— Sean" signature.
2. **Separate guest host plus strict CSP;** escape every engine field (audit flagged
   raw HTML injection at engine lines 1104, 1136–1147, 1163, 1172, 1351). Required
   before a second operator can write content.
3. **Clerk separation.** Guests who save a visit must not reach OutFront
   onboarding. Verify what a role-less user can open.
4. **Scheduled Toast price check.** Run A4's dry run weekly and send the diff to
   admin for approval.
5. **Ringing a flight.**
   - Add one open-price "Tasting Flight" button in Toast.
   - Print the flight code and total on the placemat stub.
6. **Performance.**
   - Cache versioned photos (`private, max-age=86400, immutable`).
   - Page the home grid.
   - Cache the public shelf for 5 minutes.
   - Poll the queue every 5 s, paused when the tab is hidden.
7. **Retire the Bluehost static Vault at cutover** (it can show held drafts with
   `?review=1`).
8. **Queue alert.**
   - Play a chime and show a full-width "New flight" banner.
   - Optionally ask for the guest's first name or seat at send.
   - Keep house flight names on the ticket and the mat.
9. **Guest copy and polish.**
   - Show the saving on the review step: "Three half-pours for $20 instead of
     three full pours at $35."
   - Sort bottles A–Z within each category, with one price format.
   - Hide "Explore flights" when no house flights exist.
10. **A live QR on the bar iPad** instead of printing daily table cards.
11. **Taste quiz ("tell us what you like")** if Sean wants the bigger version of B3.

---

## Part E: Guest experience (Sean approved, Dec 22): SEPARATE FOLLOW-UP PR

**Not part of PR #207** (Sean, Dec 22). Build Part E only after #207 merges, on
a new branch `codex/guest-experience` off `main`, as its own PR into `main`.
This keeps the security and audit fixes from waiting on new design work.
It gets its own fresh Claude review before release.

Reference mockups, interactive (press Play): the Claude design canvas "Spirit
Vault bookcase reveal", and source copies in
`docs/spirit-vault/design-2026-12-22/` (`bookcase-reveal.dc.html`,
`find-your-pour.dc.html`). Match the look: black bar (`#0E0D0C`), brass
(`#C9A46A`), Libre Caslon Display for headings and Libre Caslon Text for body,
left-aligned, no rounded card kit, no gradients. Build in the guest engine and
`public-landing.ts`, not as a separate app.

### E1. Bookcase reveal after a valid QR scan
- **When it shows.** The first time a guest lands on the guest home in a visit,
  right after `/v/<code>` succeeds. It never shows on the public page, and
  never to someone without access.
- **What's on screen.** Four shelves of drawn bottles, each with a cap, neck,
  body and cream label carrying a real published bottle name. Twelve to
  sixteen bottles is enough; they come from the guest payload, names only.
  One "key" bottle glows softly.
- **The key bottle.** This week's feature if the operator set one, otherwise a
  random published allocated pour, otherwise any published bottle. Add a
  `featuredSlug` setting under `ModuleConfig.settings.spiritVault` (no
  migration) with a picker on `/admin/spirit-vault`.
- **Copy.** "One of these bottles opens the Vault. Tap the one that's glowing."
- **The tap.** The key bottle is a real `<button>` with the aria-label "Tip
  <name> forward to open the Vault". Tapping it:
  1. tips the bottle forward
  2. splits the shelf down the middle, and the two halves swing open (about
     1.5 seconds in all)
  3. reveals "Welcome to the Vault" with a "Step inside" button, which goes to
     the guest home
- **Skip.** Always visible, 44 px or larger. Store the reveal as seen in the
  visit's `activity` (server-side), or `sessionStorage` in day-code mode, so it
  shows once per visit.
- **Reduce motion.** With `prefers-reduced-motion`, the reveal opens instantly
  with no swing.
- **No hand animation** (Sean, Dec 22).

### E2. Find your pour (one to three flavors)
- **Where it lives.** A screen in the guest engine. The home gets a "Find your
  pour" button next to the flight buttons.
- **The picker.**
  - Guests pick one, two or three of the seven `FLAVOR_AXES`: Sweet, Oak,
    Spice, Fruit, Smoke, Earth, Herbal.
  - Each chip carries a one-line hint, as in the mockup.
  - A fourth pick shows "Three is the most. Tap one to swap it out."
- **The results.**
  - Rank published, available bottles by the sum of their scores on the
    chosen axes. Break ties by name.
  - Show the top three, each with its name, category and a bar for each
    chosen flavor (score out of 10).
- **Actions.**
  - "Make these my flight" opens the flight builder pre-filled with those
    three.
  - "Change my flavors" goes back to the picker.
- **Rules.** Flavored and dessert whiskeys are already out of the Vault. The
  guide must never surface an unpublished or unavailable bottle.
- **Public page copy.** Make B3's public-page teaser describe this feature
  ("Pick up to three flavors you like and we'll suggest three bottles"), now
  that it exists. This replaces B3's interim wording.
- **Tests.**
  - The ranking is correct.
  - It never returns unpublished bottles.
  - A three-pick limit applies.

### E3. Bar painting on the public page
- Use the existing artwork from the website,
  `https://stonegrilleandtaphouse.com/assets/images/echo/echo-reserve-artwork.png`,
  as the hero backdrop on `/vault` (public page).
- Darken it enough that text keeps 4.5:1 contrast. Copy it into `public/`, so
  there's no hotlink to Bluehost.
- The three flight lineup photos on the Echo page (`/assets/images/flights/*.jpg`)
  can illustrate the flight teaser.
- Keep the page fast: serve modern formats, set width/height, and lazy-load
  anything below the hero.

### E4. "At the bar? Scan to unlock," always visible on the public page
- Add a slim bar pinned to the bottom of the screen on phones: "At the bar?
  Scan the code on your table". Tapping it scrolls to the QR instructions.
- It must not cover content (add bottom padding) and must not show on desktop
  if the instructions are already in view.

## Part D: Release security gate, end to end (Sean, Dec 22)

Before the Vault is linked from the restaurant website or released, a fresh Claude
review (strongest model, read-only, no access to this build's history) checks the
whole path a guest or an attacker can touch, not just this PR:

1. **Restaurant website (Bluehost, stonegrilleandtaphouse.com).**
   - Public files and folders: backups (`*.bak*`, `index.backup-*`), the static
     Vault copy and its `?review=1` drafts, `spirits.json`, PHP pages, admin
     tooling, and directory listings.
   - Security headers, HTTPS and redirects.
   - What the new Vault link and intro (Codex, `docs/vault-website-integration.md`)
     expose.
   - cPanel account hygiene (Sean checks: 2FA, FTP accounts, old users).
2. **The link from the website into the Vault.** Nothing in a URL, referrer or
   embed carries access. No open redirects.
3. **Spirit Vault on outfrontdata.com.**
   - Everything in Part A.
   - Guest payload contents.
   - The engine's raw-HTML fields (C2).
   - Rate limits on `/v/<code>`, member join and visit activity.
   - Photo access.
   - Cookie flags.
   - Caching headers.
4. **OutFront Data app.**
   - Clerk roles and middleware, including the new `BARTENDER` fence and what a
     role-less guest account can reach.
   - Every API route and server action checks auth and tenant.
   - The investor read-only redirect.
   - The demo database isolation.
5. **Data and secrets.**
   - Supabase: row-level security or service-role use, public keys, storage
     buckets (bottle photos).
   - Toast, Plaid and QBO tokens encrypted at rest (`ENCRYPTION_KEY`).
   - Vercel environment variables: which values reach the browser
     (`NEXT_PUBLIC_*`), and whether preview deployments share production data.
   - Inngest endpoint signing.
   - Logs that could hold codes or personal data.
   - The guest email export.
6. **Dependencies.** `npm audit` and known CVEs in Next, Clerk and Prisma at the
   versions in `package.json`.

Output follows the same format as the Dec 21 audit:
- must fix, ranked
- should fix
- checked and sound

Claude verifies each finding before it goes to Codex. Nothing ships until the
must-fix list is empty and Sean approves. Items that need Sean's own access (cPanel,
Vercel, Supabase, Clerk dashboards) come back as a short checklist for him.

## Codex handoff

**Branch.** Work on a new branch `codex/audit-fixes-2026-12-22` off
`codex/echo-consolidated` (PR #207 head `ed14354`). Open a PR into
`codex/echo-consolidated` so the review diff shows only this work.

**Scope.** Part A (A1–A5) and Part B (B1–B8) only. Part E is a separate follow-up PR after #207 merges (see Part E). Part C is out of scope.

**Rules.**
- Follow `CLAUDE.md` and `AGENTS.md`.
- One commit per item, titled with its ID (`A1: …`, `B3: …`).
- Tests are required for every A item and for B1, B2, B4 and B8.
- `npx tsc --noEmit` and `npm test` must be green before each push.
- Write the A1 migration, but **do not apply it**. Sean runs migrations. Put the
  run line in the PR description.
- Write the A4 script, but **do not run it** against production. Sean runs it.
- No merge, no deploy, no Bluehost upload, no production database writes.
- Do not change pricing rules, guest content rules or the public landing layout
  beyond what is specified here.
- Where this doc says **(Sean confirms)**, build the default. If the PR thread
  shows Sean changed it, build his choice.
- If a design here turns out to be wrong in the code, stop and say so in the PR
  instead of improvising.

**Done means.**
- Every A and B item has a commit.
- The tests listed above exist and pass.
- The PR description lists:
  - the migration run line
  - the script run lines (dry run and apply)
  - anything left for Sean
- Then hand back. A fresh Claude audit reviews the PR, then the Part D security
  gate runs before Sean decides on release.
