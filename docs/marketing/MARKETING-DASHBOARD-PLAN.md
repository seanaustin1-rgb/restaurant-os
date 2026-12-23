# Marketing suite: plan (2026-12-22, draft)

Sean, Dec 23: this is a marketing suite, not a single dashboard. Newsletters, reviews,
social posts and campaign results are part of it. It is built per restaurant so it can be
offered to other operators as part of the OutFront package.

Sean wants a semi-automated marketing dashboard that a manager can run. It replaces the
old `stonegrilleandtaphouse.com/admin/bbdash.html` page, which exposed its admin secret.
Mailchimp does the sending, because Toast's own marketing is too limited for this.
Workflow: Claude designs, Codex builds, and a fresh Claude review runs before release.
Nothing sends to guests without a person approving it.

Status: **planning only.** No code is in this PR. Open decisions are listed at the end.

## Where it lives

- A **Marketing** module inside OutFront Data (`/marketing`), registered in
  `src/lib/modules.ts`. It is not on the restaurant website.
- **Logins.** Clerk, one login per person. Add a `MARKETING` role: it can open
  `/marketing` only. No financials, settings or Vault admin. The owner keeps
  full access. It reuses the per-person role pattern designed for the bar
  (#207, A1).
- **Server only.** Toast keys live in Vercel environment variables; each restaurant's
  Mailchimp key is stored encrypted per restaurant (see the phase 1 spec). No key, guest email or guest list is ever sent to a browser except
  the page the signed-in manager is viewing.
- Retire the old Cloudflare Workers (`mailchimp-proxy`, `toast-guest-sync`)
  once this replaces them.

## Data we have

| Source | What it gives | Limits found Dec 22 |
|---|---|---|
| Toast Orders API (already connected, `orders:read` only) | Sales, items and timing; no guest identity | Guest contact info needs the `guest.pi:read` scope, which requires Toast legal approval. Even with it, the customer object is empty for in-store orders; it is filled mainly for takeout and online orders. Toast has no new-guest feed. **So Toast cannot tell us which dine-in guests came on a given night.** |
| Toast Guestbook / Email Marketing | Subscription status, CSV export of guests and lists | Exports are manual CSVs. Opt-in is captured on digital receipts, online ordering, loyalty and kiosk. |
| Spirit Vault (once visit accounts are on) | Verified-email guests, with views, favorites and flights | Only guests who save a visit. |
| OutFront ledger | Sales by day; promo results in dollars | Earned sales from Toast are the measure (CLAUDE.md). |

**Consent rule.** Only guests with a recorded marketing opt-in are synced to
Mailchimp. An order email is not consent. Every send carries an unsubscribe,
and Mailchimp's unsubscribes are never re-added.

## Tagging and interests (Sean, Dec 22)

Two Mailchimp features, used together:

- **Groups: what the guest asks to hear about.** The guest picks these on a
  signup form, a preferences page, or the Vault guest account ("Keep me posted
  on"): whiskey dinners, burger night, flight nights, new bottle arrivals, wine,
  events. Guests can change them anytime. This is the main way to target.
- **Tags: what we know they did.** We apply these, never the guest. Because
  Toast gives no dine-in identity, attendance tags come from sources that do
  capture an email with consent:
  - **Event tickets and reservations** (whiskey dinners, pairing dinners): the
    ticket or reservation email gets tagged `whiskey-dinner-2026-01`, and so on.
  - **Night-of check-in QR** on table cards for themed nights, such as "Burger
    night: scan for the next one." The guest enters their email, opts in, and is
    tagged `burger-night`. Use a small next-visit perk only if Sean wants one.
  - **Spirit Vault visits and flights** (verified email, saved visit): tags like
    `flight-taker` and `rye-fan`, plus favorites.
  - **Takeout and online orders**, only if Toast grants `guest.pi:read` and the
    guest opted in. This is optional and needs Sean to request the scope from Toast.
  - **Toast Guestbook CSV exports**, filtered by visit behavior, imported by
    Sean: a manual supplement.
- A burger special then goes to (group `burger-night`) OR (tag `burger-night`),
  opted in only.

## Phases

1. **Clean list, groups and tags.** Set up Mailchimp groups and the check-in QR flow.
   A nightly Inngest job builds the guest list from
   opted-in sources (Vault, check-in QR, event tickets, Guestbook imports) and upserts it to Mailchimp with tags: `bourbon-fan`,
   `rye-fan`, `flight-taker`, `regular`, `lapsed-60`, `friday-regular`, `vault-member`.
   The first import from Toast Guestbook is a CSV, run by Sean.
2. **Set-and-forget flows** in Mailchimp's Automation flows (Customer Journeys).
   OutFront fires each guest's start through the trigger API:
   - welcome after a first visit
   - "we miss you" at 60 days
   - birthday, if collected
   - anniversary, if collected (booking nudge a week out)
   - "a bottle you favorited is back," and "a new arrival in your style"
3. **Slow-night assist.** The dashboard flags a soft night ahead, using OutFront
   sales by day of week plus events. It drafts a targeted campaign with Claude,
   such as a rye flight night for `rye-fan`. The manager edits it, then
   approves, then it sends. Drafts never state facts that aren't in the Vault
   or the events list.
4. **Newsletter.** A newsletter builder inside the suite. OutFront pulls the period's
   new arrivals, feature bottle, events, flight nights and Auger releases into a draft;
   The system writes the whole newsletter, ready to send: subject, copy and layout, from
   those facts only, with suggested interest groups (Auger, Echo's Reserve, Maker's House).
   Sean or the marketing manager gives it a quick look, tweaks if needed, and approves.
   Nothing sends without that approval. It sends as a Mailchimp campaign. Cadence (Sean, Dec 23): a short
   weekly edition for new releases: new beers (Auger and guest taps), new wines, new
   spirits, and any spirit in a short-term spotlight. Plus a longer monthly edition:
   the month in review ("what you may have missed"), what's coming next quarter, and
   upcoming opportunities (events, private dining, tickets).
4a. **Reviews (Sean, Dec 23: in this build, not later).** Pull Google and Yelp reviews
   into the suite, flag low ratings fast, and draft a reply a manager edits and approves
   before it posts. Replies use only facts from the review and the venue; nothing
   posts unapproved. Check Google Business Profile and Yelp API terms before building.
4b. **Social posts (Sean, Dec 23: in this build).** Reuse the newsletter's content to
   draft Instagram and Facebook posts; same review-and-approve step before posting.
5. **Results in dollars (in this build; Sean, Dec 23).** Every campaign, newsletter and post shows that night's or week's sales against the forecast, labeled "vs. forecast", not "revenue generated", until holdout data can support attribution. Toast can't tie dine-in sales to a guest, so start at the
   venue level: for each slow-night send, compare that night's earned sales with its
   forecast (#218). Guest-level holdout results wait until there's a reliable identity
   link (Vault visits, tickets, or Toast `guest.pi:read` for takeout).
6. **Text messages (later).** For same-day offers. Needs separate texting
   consent (TCPA) and Mailchimp's texting add-on.

## Later: Echo's Passport (growth phase, not the start; Sean, Dec 22)

Build this only after phases 1–3 are running.

- **The passport.** A stamp page in the guest's Vault account. Guests check in
  at themed events (whiskey dinners, burger night, flight nights, pairing
  dinners) by scanning that night's QR code.
- **Stamps.** A code works only during the event. A guest gets one stamp per
  event.
- **Milestones**, at perhaps 5 and 10, earn status and experiences, not
  discounts:
  - a name on a Passport Holders plaque
  - first call on allocated bottles
  - a seat at a members-only tasting
- **Rewards.** No free or discounted alcohol as a reward until Sean confirms
  the Pennsylvania rules with his compliance contact.
- **Tags.** Every stamp is also a Mailchimp tag.

## Stack

| Piece | Use, adapt or skip | Why |
|---|---|---|
| Mailchimp Marketing API v3 (official `@mailchimp/mailchimp_marketing`) | **Use**, server side | Lists, tags, campaigns, reports, and the Automation-flow trigger for each guest. Check the current package version and docs at build time. |
| Inngest (already in the stack) | **Use** | Nightly sync, slow-night checks, retries. |
| Claude API | **Use** for drafts only | In Sean's voice, with a person always approving. |
| Toast Email Marketing | **Skip as sender** | Sean is moving off it. It stays as an opt-in source. |
| Mailchimp's hosted MCP server | **Skip for now** | Useful for ad-hoc Claude sessions, but not for production automation. |

## Rules

- Pennsylvania alcohol advertising rules apply to drink promotions. Sean
  confirms the specifics with his compliance source before the first alcohol
  promo.
- Guest data stays in OutFront's database and Mailchimp. It never goes into
  logs, prompts beyond what a draft needs, or the website.
- One Mailchimp audience per venue. The module is tenant-scoped like the rest of
  OutFront.

## Decisions (Sean, Dec 22)

1. **First job:** the dashboard opens with a goal pick (slow night, win-back, list growth). Slow nights is built first. Phase 1 (clean list, check-in QR, tags) still comes before it.
2. **Manager user:** Sean or another manager, each on their own Clerk login with the `MARKETING` role. Only that role drafts and approves sends.
3. **Birthdays and anniversaries:** collected. Two optional month-and-day fields on the Vault sign-up (no year); each feeds its own yearly flow. The anniversary email is a booking nudge about a week out. No open "other dates" field.

4. **Brands:** one restaurant, one Mailchimp audience. Auger Brewing, Echo's Reserve and
   Maker's House / Stone Grille are interest groups the guest picks (one building, one
   Toast, shared guests and sales). Split a brand into its own restaurant only if it gets
   its own location, POS or guest base (e.g. Auger distribution or a separate taproom).

## Open decisions (Sean)

Settled Dec 23: Guestbook imports trust Toast's opt-in and send one welcome email with
unsubscribe and interest choices.


1. Which Mailchimp plan, given the automation and texting features it includes? Settle before flows are turned on.
