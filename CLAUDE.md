# CLAUDE.md — Restaurant OS / OutFront Data

This file is the hub for every project in this repo. Each project has a section
below with its sources of truth and its non-negotiables.

**Read `docs/PRODUCT-MAP.md` first.** It is the single-page orientation for this
repo: data model, live connectors, dashboard architecture, current debt, and
the active execution specs.

**Business model & priorities:** `docs/strategy/2026-10-18-business-model-and-v1-gate.md`.
OutFront is the business, Spirit Vault is a module the operator turns on, and V1 on
Stone Grille is the gate. Read it before any billing, entitlement, channel, or Vault work.

## How to work here (applies to every task)

1. **Not covered here? Ask before building.** If the task touches a project, system
   or decision this file doesn't cover, or contradicts something here, stop and ask
   Sean the questions that would change the build (scope, data source, who runs it,
   what "done" looks like) before writing code. When the project is new, the PR
   that starts it also adds its section to this file.
2. **Off the shelf first.** Before building, search GitHub, npm, Anthropic's plugin
   directory, and the features of tools already in the stack (Toast, Supabase,
   Vercel, Clerk, Inngest, Prisma). Report the best two or three: use, adapt, or
   skip, with license, last update and adoption. Build from scratch only when
   nothing fits, and say why.
3. **Current docs, not memory.** Check the current documentation for any library,
   API or framework feature before using it, and match the versions in `package.json`.
4. **Simplest thing that works.** Prefer existing code, the standard library and
   built-in platform features over new dependencies or abstractions.
5. **Replies to Sean:** say what happened, then what's next or what's needed from
   him. No recaps, no repetition. Ask at most one question. Don't post updates on
   bot notifications unless something changed.
6. **Sean decides outward actions.** Merge a PR, upload to Bluehost, or write to the
   production database only after Sean's explicit yes for that action. Claude never
   runs production imports or migrations; Sean runs them from the documented run line.

## OutFront Data — financial core

### Non-negotiables

- **Two financial spines exist.** Legacy `Transaction`→`TapBucket` and the
  clean ledger (`RawSourceEvent`→`NormalizedFinancialEvent`→`LedgerEntry`).
  New dashboard math reads the ledger with a legacy fallback (Cash Oxygen is
  the pattern). Never add a third path.
- **Categorization goes through `categorize()`** in
  `src/lib/categorization/rules.ts`, the one decision shared by Plaid sync,
  statement import, and `scripts/reapply-rules.ts`. Never fork it.
- **Rule edits do NOT retro-move existing rows.** After any rule change, run
  `scripts/reapply-rules.ts --tenant <slug>` (dry run), then again with
  `--commit`. It moves bank-fed, non-override rows and re-mirrors each to the
  ledger; rows already decided on `/settings/sources/review` are held, not
  overwritten. Don't use `reapply-categorization-ledger.ts` for this — it only
  fills UNCATEGORIZED / confidence ≤ 0 rows and writes by default.
- **KEYWORD rules are guarded:** word-start matching in the engine, stopword
  rejection in `signatureOf` and `keywordPatternProblem`. Don't relax these;
  a broad keyword rule misfiled $17.7k of labor in June 2026.
- **Signals stay deterministic.** `src/lib/dashboard/signals.ts` is shared by
  Operator and Investor views: no AI, no overclaiming, honest degradation.
- **Allocation basis = Toast earned sales, not bank deposits.** Cash-tip-heavy
  restaurants make deposits an unreliable basis. Plaid is fundability truth.
- **Demo writes only ever hit `DEMO_DATABASE_URL`** (`demoPrisma` no-ops when
  unset). Production data is untouchable from demo paths.
- **Investor role is read-only** and hard-redirected to `/investor`.

### Useful entry points

- Exception triage: `scripts/summarize-sync-exceptions.ts [slug]`
- V1-gate streak: `scripts/clean-day-status.ts <slug> [--evaluate]` (rules in `src/lib/financial-ledger/clean-day.ts`)
- Module registry: `src/lib/modules.ts` · Source maps: `src/lib/source-map.ts`
- Profit First engine: `src/lib/profit-first/` · Inngest: `src/lib/inngest/functions.ts`

## Spirit Vault (Echo's Reserve at Stone Grille)

### Where it lives

- **Source data:** `docs/spirit-vault/spirit-vault-data.js`. **Guest page engine:**
  `docs/spirit-vault/spirit-vault-prototype.html`. The same engine serves both sites.
- **outfrontdata.com/vault** reads the database (`src/app/vault/route.ts`,
  `src/lib/spirit-vault/vault-payload.ts`), tenant = Vercel `SPIRIT_VAULT_RESTAURANT_ID`.
  Admin edits and flights: `/admin/spirit-vault`, `/admin/spirit-vault/flights`.
  Guest access: today's code (`/admin/spirit-vault/today`, reprint daily) or a
  member code (`/vault/join`); see `src/lib/spirit-vault/vault-access.ts`.
- **stonegrilleandtaphouse.com/echos-reserve/vault/** is a static copy on Bluehost.
  Build: inline the data file into the prototype HTML. Upload over
  `public_html/website_f69777da/echos-reserve/vault/index.html` (the addon-domain
  root). Never upload to `public_html/` itself, which is thecoppercrust.com. Back up
  the live file first, then verify the live page. Admin edits do NOT reach this copy.

### Getting data into production

- `scripts/import-spirit-vault.ts`: dry run first, then
  `--apply --production --expect=<records>/<published> --confirm-target=<ref>` with
  `SPIRIT_VAULT_PROD_TARGET` set. Run line is in the script header. Sean runs it.
- Production's `DIRECT_URL` is the Supabase **session pooler** (port 5432); the
  transaction pooler (6543) is refused. After pulling, run `npm install` (its postinstall
  runs `prisma generate`) or `npx prisma generate`; a stale client fails the import.
- Once a bottle is in the database, admin owns its publication status and venue
  fields. Re-import rules for a second import are an open follow-up; settle them
  before anyone runs one.

### Guest content rules

- **No prices on the website's Echo page list.** Prices show inside the Vault only.
- **Only text Sean entered** appears under his name (Sean's Notes, curator cue).
- **Why We Carry It** comes only from verified reviews or awards; never padded.
  Bronze medals and scores under 88 can show as press, never as Why We Carry It.
- **Distillery stories:** sourced, written in our own words, only confirmed dates;
  leave blank rather than guess.
- Placeholder text ("Pending…") never shows to guests (`guestText()`), and is never
  stored as curated content (`curatedText()`).
- Flavored and dessert whiskeys stay out of the Vault. Venue prices and operator
  notes never go in shared definition fields.
- **No purchasing details in `spirit-vault-data.js`** (invoice cost, discounts, tax,
  distributor terms). The file ships inside the public Bluehost page, drafts included.
  Costs live in Liquor Pricing.xlsx. Guarded by `guest-data-privacy.test.ts`.
- Verification log: claude.ai project doc `claude/vault-verification-log.md`.

## Marketing suite (planned, Dec 22; newsletter added Dec 23)

- Plan: `docs/marketing/MARKETING-DASHBOARD-PLAN.md`; decisions settled Dec 22 (only the
  Mailchimp plan is open). Build spec for Codex after #207:
  `docs/marketing/PHASE-1-BUILD-SPEC.md`. Slow-night forecast already merged (#218,
  `/modules/slow-nights`). Mailchimp stays off until Sean sets it up fully.
- It lives in OutFront (`/marketing`), not on the restaurant website. It uses a
  per-person `MARKETING` role. Mailchimp keys stay server-side only.
- Only opted-in, email-confirmed guests are subscribed in Mailchimp; unsubscribes and
  suppressions are always pushed, for any address. A person approves every send. No AI draft
  goes out unreviewed.
- It replaces `bbdash.html` and its Cloudflare Workers, which exposed an admin
  secret on Dec 22.

## Conventions

- Tests: Vitest, colocated `*.test.ts`. `npm test` must be green before push.
- Scripts follow the `scripts/run-allocation-ledger.ts` style: doc header with
  the exact `npx dotenv -e .env.local -o -- tsx …` run line; dry-run by default
  when they write.
- CI on every PR: Typecheck, Test, Build (required). Codex reviews are advisory;
  verify each finding before acting. A fast Vercel preview failure or a `next/font`
  error in Build is a known flake; rerun.
- `AGENTS.md` holds Codex reviewer conventions; `docs/SESSION-HANDOFF.md`
  RESUME HERE blocks hold session state. Update the handoff when you stop.
