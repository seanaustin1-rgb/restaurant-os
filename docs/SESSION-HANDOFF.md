# Session handoff: current state

**As of Dec 31, 2026.** `main` is `09a1d9c` (#240). Every merge to main deploys to outfrontdata.com.
Read `CLAUDE.md` first, then this. Older history: `docs/archive/SESSION-HANDOFF-through-2026-12-28.md`.

Labels: **checked** = read from the repo Dec 31. **reported** = from Dec 23 to 28 session notes,
not rechecked. Confirm reported items before acting on them.

## Start here: the V1 gate

Nothing sells to outside operators until Stone Grille reconciles clean for **7 days in a row with
no manual fixes**, and `compare-spines` agrees. The current streak is **unknown**; nobody has
recorded a reading since the clean-day check was built in November.

1. Confirm production has every migration, especially `20261121120000_add_reconciliation_day`.
   The clean-day check can't store results without it. Sean runs:
   `npx dotenv -e .env.local -o -- prisma migrate status`
2. Read the streak and today's blockers (read-only):
   `npx dotenv -e .env.local -o -- tsx scripts/clean-day-status.ts stone --evaluate`
3. Count open exceptions (July: 373):
   `npx dotenv -e .env.local -o -- tsx scripts/summarize-sync-exceptions.ts stone`
4. Sean clears them at `/settings/sources/review`. Runbook: `docs/fable-5/RUNBOOK-stone-triage.md`.
5. Check the two sets of books agree within 1%:
   `npx dotenv -e .env.local -o -- tsx scripts/compare-spines.ts "Stone Grille"`
6. Spot-check Tax Vault, Cash Flow, Spending and Forward Cash against real numbers.
7. The next morning, see how many new exceptions arrived. More than single digits means a
   categorization rule is missing. Fix the rule, then use `scripts/reapply-rules.ts`.

After the gate: Spec G, the 13-week cash forecast (see `CLAUDE.md` for where the spec is), and the order of work in
`docs/strategy/2026-10-18-business-model-and-v1-gate.md`.

## Staff training: built, not ready to merge

Design #235, build #236 to #239, stacked in that order. Branch heads haven't changed since the
Dec 28 review (checked), so none of these fixes are in. Claude takes over the fixes.

**Blocks release**
- Word and PDF uploads fail in a production build. The build rewrites the module reference
  passed to the import worker. Tests don't catch it.
- Word and PDF quizzes are rejected even when formatted correctly. Plain text works.

**Fix before the manager uses it**
- A small edit takes a live lesson down and resets progress by default. Keep it live. While it's
  down, a module can show as complete without it.
- Publish stays active on live lessons, and pressing it again reposts the lesson as new.
- The older "Team drafts" Publish button doesn't work for written lessons.
- Losing the connection freezes on "Saving…" and the work is lost.
- PDF lessons arrive as one long paragraph.
- Assignments can't be removed, and invited staff can't be assigned before their first login.
- Finished lessons don't show as done when reopened. Assigned modules without a due date aren't marked.
- Some errors show database text instead of what to fix.

**Release:** add tests for the upload failures, get a fresh review, walk through it on a real phone
with a real staff login, then Sean applies `20261228120000_team_written_training` **before** #236 merges.

## Spirit Vault: live

- 280 bottles in production, 7 of them imported Dec 26 as drafts (reported). They need photos, a Toast
  price check and publishing: Botanist Distiller's Strength, Moko Agrum, El Tesoro Blanco,
  El Tesoro Reposado, Uncle Nearest 1856, MGP Chapter One 10, Barrell Cigar Blend.
- Uncle Nearest 1856 is priced at $12.50 assuming a 750 ml bottle. Sean to confirm the size.
- Sean said Dec 28 that the Botanist listing is right. Leave Botanist Islay Dry as it is.
- Not yet confirmed on paper: the legal-size spirits menu (#240) and the new placemat (#234).
- Still to photograph: 1800 Añejo, Blanco and Reposado, Belvedere Organic, Bluecoat Barrel
  Finished, Tarquin's Blood Orange.
- House flights to build in admin: Bottled-in-Bond Heritage and Jeptha Creed. Then reprint the menu.
- WhistlePig 12 has no Vault record yet.
- The old Vault copy at stonegrilleandtaphouse.com/echos-reserve/vault/ showed outdated prices on
  Dec 27. Sean to decide whether to point it at the live Vault.
- **Waiting on Sean's yes:** let anyone browse and build a flight without a code, and require the table
  code only to send it to the bar.
- Importer doesn't update awards on bottles already in production, so New Riff's 2026 award doesn't
  print. Changing that means changing `docs/spirit-vault/REIMPORT-RULES.md`, which needs Sean's yes.
- Guest visit accounts are off. Before turning them on, revisit the cap of 10 per outside address:
  iPhones on Private Relay don't show the restaurant's address, and its Verizon address can change.

## Parked

- Speakeasy door entrance: draft on `claude/speakeasy-door`. Sean hasn't approved it.
- Guest ratings, notes, Most Loved and Most Poured: design is in #213, branch
  `claude/guest-experience-followup`. Its `FOLLOW-UP-2026-12-22.md` is not on main.
- Marketing suite: #215, plan only.
- #216 Vault to Toast price sync still targets a branch that has merged. Retarget or close.
- #222 can be closed.

## Housekeeping

- About 180 branches (checked). About 18 older pull requests were still open on Oct 18 (reported).
  List them for Sean and close or delete only on his yes. Don't touch #170: it copies demo data to production.
- `.claude/settings.json` turns on a third-party plugin, `ecc` from `affaan-m/ECC`. Sean to decide
  whether to keep it.

## Setup and secrets

- Node 24. `npm install`, put `.env.local` in place, then `npm run dev`. Never commit `.env.local`.
- **Where secrets go:**
  Three separate places, and setting one doesn't fill the others: Vercel for the live site,
  `.env.local` for a local computer, and the environment settings for Claude Code on the web.
- Toast uses two credential sets: analytics and operational. See `.env.example`.
- Windows: if PowerShell refuses `npx`, use `npx.cmd`.
- Supabase production project ref: `rweclputxgwutykinlbr`. Preview: `vqlasahqhcqkknxlqehb`.
- Stone Grille's restaurant ID (`cmpvtkou90000syl9ziir8nlj`) is not the Supabase project ref.
