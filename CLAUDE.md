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
   This holds on the restaurant PC too, even though its `.env.local` may reach production:
   check which database a script points at before running it, and give Sean the exact
   command for anything that writes.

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
- **13-week cash forecast (Spec G):** no code merges until the V1 gate clears. The spec is
  still in the claude.ai project (`claude/SPEC-G-forward-cash-13-week.md`); copy it into
  `docs/specs/` before starting.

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
  Sean's December 14 guest-account change is implemented behind
  `SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED` (default false). After the documented
  migration and Clerk setup, the daily QR starts one server-timed four-hour visit
  per signed-in account per venue day. Anonymous browser and outside-network limits
  are best effort. There is no staff extension. Five wrong codes within one hour
  lock that IP out for one hour; correct scans do not count as guesses.
  ordinary accounts use verified email instead of bartender-issued membership
  codes. Saving preserves activity without extending access or granting a paid
  membership. Setup and the manual Toast audience bridge are documented in
  `docs/spirit-vault/VISIT-ACCOUNTS.md`. Legacy membership codes remain separate.
- **Printed spirits menu:** `/admin/spirit-vault/menu` (operator/manager only).
  It prints Sean's approved legal two-sided layout from `src/lib/spirit-vault/menu-sheet.ts`
  (whiskey front; agave, gin, rum, vodka and amari back). Dessert whiskeys are not in the Vault,
  so their names and prices are a short list in that file, for Echo's venue only.
  Guest flights are 2–4 pours at ¾ oz each, with a 15% premium rounded UP to $0.50.
  Guest requests go to `/admin/spirit-vault/queue`, identified only by an automatic
  flight code shown to the server. Admin and bartender pages poll for waiting prints.
  The server verifies venue access, current offers and the quoted total before storing
  the lineup; retries are idempotent. Staff open the preserved lineup as a placemat
  and explicitly confirm printing (the queue asks "Did it print?" once the placemat is opened). Price/availability changes block an obsolete print.
  This requires migration `20261214090000_guest_flight_queue`; Sean runs migrations.
  After staff confirmation, completed flights remain gray in **Completed today**,
  with their recorded print time and Reprint. **History** filters the last 12 months
  by handled date or flight code. Today's view uses the venue's 4 a.m. service-day cutoff by default; unfinished
  requests carry over. History is a view, not a deletion job. Completed reprints use
  the historical snapshot and never create another order or overwrite its print time.
  No POS order, payment or unattended printer integration is implied.
  Admin and bartender flight screens show whether prices, available published
  bottles, pours or house flights differ from the last confirmed printed version.
  Staff print in the app, replace the old menus, then explicitly confirm. Opening
  or canceling the print dialog never clears the flag. The shared venue snapshot
  lives in existing `ModuleConfig.settings` under `spiritVaultPrintedMenu`; no new
  migration. Availability is the Vault's recorded status, not a physical bottle count.
  Stale house-flight prices/servings require review and re-save before printing.
- **stonegrilleandtaphouse.com/echos-reserve/vault/** is a static copy on Bluehost.
  Build: `npx tsx scripts/build-spirit-vault-static.ts <new-output.html>`.
  Never upload the raw prototype or data file. The static copy is not an access gate.
  After Sean approves the website cutover, upload the sanitized output over
  `public_html/website_f69777da/echos-reserve/vault/index.html` (the addon-domain
  root). Never upload to `public_html/` itself, which is thecoppercrust.com. Back up
  the live file first, then verify the live page. Admin edits do NOT reach this copy.

- **Placemat:** `src/lib/spirit-vault/echo-mat.ts` prints both guest flights (bar queue) and house
  flights (`?layout=echo`). House flights show their description as the line under the title. Each pour
  shows its best verified award (`recognition.ts`) and a reviewed founding year (`maker-since.ts`).
  Add a year only when it is settled and belongs to the maker printed; leave it blank when unsure.
  Text that doesn't fit disables Print, so check long names and notes after layout changes.

- **Daily table cards:** `/admin/spirit-vault/today?layout=sheet` prints two per letter sheet.
  The restaurant PC prints one sheet at 10 a.m. through `scripts/windows/print-vault-cards.ps1`
  (setup: `install-vault-cards.ps1`), which reads `/vault/daily-cards` with
  `SPIRIT_VAULT_PRINT_TOKEN`. The QR is on these cards, not on the flight placemat.

### Getting data into production

- `scripts/import-spirit-vault.ts`: dry run first, then
  `--apply --production --expect-changes=new:<N>,touched:<M> --confirm-target=<ref>` with
  `SPIRIT_VAULT_PROD_TARGET` set. Run line is in the script header. Sean runs it.
- Production's `DIRECT_URL` is the Supabase **session pooler** (port 5432); the
  transaction pooler (6543) is refused. After pulling, run `npm install` (its postinstall
  runs `prisma generate`) or `npx prisma generate`; a stale client fails the import.
- Once a bottle is in the database, admin owns its publication status and venue
  fields. Re-import rules and the dry-run confirmation workflow are in
  `docs/spirit-vault/REIMPORT-RULES.md`.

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
  distributor terms). The sanitized public build drops drafts and internal fields.
  Costs live in Liquor Pricing.xlsx. Guarded by `guest-data-privacy.test.ts`.
- Verification log: claude.ai project doc `claude/vault-verification-log.md`.

## Team Hub (staff training)

- **Code:** `src/lib/team/`, `src/app/team/`. **Spec:** `docs/fable-5/SPEC-F-team-hub.md`.
  The written lessons, modules and quizzes design is in #235, not on main yet.
- Used by about 44 staff on phones and a manager who isn't technical. Test on a phone width.
- Quiz answers never reach the browser before submission; grading happens on the server.
- Apply the training migration before merging #236. In the other order Team Hub goes down.

## Marketing suite

- Not built. The plan and phase 1 spec are in #215. Don't start until Sean says so.
- Sean or the marketing manager approves everything before it sends. Mailchimp stays off
  until Sean is ready to set it up.

## Conventions

- Tests: Vitest, colocated `*.test.ts`. `npm test` must be green before push.
- Scripts follow the `scripts/run-allocation-ledger.ts` style: doc header with
  the exact `npx dotenv -e .env.local -o -- tsx …` run line; dry-run by default
  when they write.
- CI on every PR: Typecheck, Test, Build (required). Codex reviews are advisory;
  verify each finding before acting. A fast Vercel preview failure
  is a known flake; rerun. App fonts are stored in `src/app/fonts/`, so builds never need Google.
- **Workflow (Sean, Dec 31, replaces Dec 22):** Claude designs and builds in Claude Code.
  Someone other than the builder reviews before release: Codex when it has quota,
  otherwise a fresh Claude session that didn't write the code. A green Codex check is not
  proof of a review; read its comment, because it also goes green when quota is out.
  Money math, access control and migrations always get that second review.
- **When Codex builds instead:** Claude names the piece and the reason, and Sean says yes.
  Good reasons: a self-contained piece with a finished spec that can run in parallel, or a
  bug Claude has failed to fix twice. Claude then reviews it. One agent per branch.
- Older docs that say "Claude designs, Codex builds" or "Codex lane" describe the old split.
- `AGENTS.md` holds Codex conventions. `docs/SESSION-HANDOFF.md` holds current state only:
  rewrite it when you stop, don't stack dated blocks. History is in `docs/archive/`.
