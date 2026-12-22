# Marketing dashboard: plan (2026-12-22, draft)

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
- **Server only.** Mailchimp and Toast keys live in Vercel environment
  variables. No key, guest email or guest list is ever sent to a browser except
  the page the signed-in manager is viewing.
- Retire the old Cloudflare Workers (`mailchimp-proxy`, `toast-guest-sync`)
  once this replaces them.

## Data we have

| Source | What it gives | Limits found Dec 22 |
|---|---|---|
| Toast Orders API (already connected) | Guest name and email on orders, when available; visit dates, spend, items | Toast has no webhook or feed for new guests. Guest info only comes through orders, with the right scopes. |
| Toast Guestbook / Email Marketing | Subscription status, CSV export of guests and lists | Exports are manual CSVs. Opt-in is captured on digital receipts, online ordering, loyalty and kiosk. |
| Spirit Vault (once visit accounts are on) | Verified-email guests, with views, favorites and flights | Only guests who save a visit. |
| OutFront ledger | Sales by day; promo results in dollars | Earned sales from Toast are the measure (CLAUDE.md). |

**Consent rule.** Only guests with a recorded marketing opt-in are synced to
Mailchimp. An order email is not consent. Every send carries an unsubscribe,
and Mailchimp's unsubscribes are never re-added.

## Phases

1. **Clean list and tags.** A nightly Inngest job builds the guest list from
   opted-in sources and upserts it to Mailchimp with tags: `bourbon-fan`,
   `rye-fan`, `flight-taker`, `regular`, `lapsed-60`, `friday-regular`, `vault-member`.
   The first import from Toast Guestbook is a CSV, run by Sean.
2. **Set-and-forget flows** in Mailchimp's Automation flows (Customer Journeys).
   OutFront fires each guest's start through the trigger API:
   - welcome after a first visit
   - "we miss you" at 60 days
   - birthday, if collected
   - "a bottle you favorited is back," and "a new arrival in your style"
3. **Slow-night assist.** The dashboard flags a soft night ahead, using OutFront
   sales by day of week plus events. It drafts a targeted campaign with Claude,
   such as a rye flight night for `rye-fan`. The manager edits it, then
   approves, then it sends. Drafts never state facts that aren't in the Vault
   or the events list.
4. **Weekly content kit.** New arrivals, the feature bottle, events and flight
   nights become a draft newsletter the manager reviews.
5. **Results in dollars.** For each send, compare earned sales from tagged
   guests over the next 7 and 14 days against a holdout group. Show the result
   on the dashboard.
6. **Text messages (later).** For same-day offers. Needs separate texting
   consent (TCPA) and Mailchimp's texting add-on.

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

## Open decisions (Sean)

1. The first job: fill slow nights, bring back lapsed guests, or grow the list?
2. Which Mailchimp plan, given the automation and texting features it includes?
3. Who is the manager user?
4. Do birthdays get collected (a Vault sign-up field), or skipped?
