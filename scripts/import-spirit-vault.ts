/**
 * Import the Spirit Vault guest records (docs/spirit-vault/spirit-vault-data.js,
 * the same data the live Bluehost Vault renders) into the #137 split schema
 * (SpiritDefinition / VenueSpirit / SpiritPour / SpiritPriceObservation).
 *
 * Step 1, DRY RUN (always first; reads only, writes nothing). Note the
 * "records" and "published" counts it prints; step 2 makes you type them back.
 *
 *   Demo DB:
 *   npx dotenv -e .env.local -o -- node scripts/demo-db.cjs "npx tsx scripts/import-spirit-vault.ts --restaurant=<restaurantId> --require-db"
 *
 *   Production (outfrontdata.com) — uses the DIRECT connection, not the pooler:
 *   npx dotenv -e .env.local -o -- bash -c 'DATABASE_URL="$DIRECT_URL" npx tsx scripts/import-spirit-vault.ts --restaurant=<restaurantId> --require-db'
 *
 * Step 2, APPLY.
 *
 *   Demo DB (ref must be on the non-prod allowlist):
 *   SPIRIT_VAULT_ALLOWED_TARGETS=<demo-ref> \
 *   npx dotenv -e .env.local -o -- node scripts/demo-db.cjs \
 *     "npx tsx scripts/import-spirit-vault.ts --restaurant=<restaurantId> --apply --expect=<records>/<published> --confirm-target=<demo-ref>"
 *
 *   Production — Sean runs this himself; Claude never does:
 *   SPIRIT_VAULT_PROD_TARGET=<prod-ref> \
 *   npx dotenv -e .env.local -o -- bash -c 'DATABASE_URL="$DIRECT_URL" npx tsx scripts/import-spirit-vault.ts --restaurant=<restaurantId> --apply --production --expect=<records>/<published> --confirm-target=<prod-ref>'
 *
 * Guards (all must hold before a single row is written):
 *   • --apply is required to write; default is a dry run with ZERO writes.
 *   • --restaurant=<id> is required and must resolve to an existing Restaurant —
 *     the tenant is NEVER guessed.
 *   • --expect=<records>/<published> must equal the plan (the counts the dry run
 *     printed), with zero validation failures and zero duplicate keys.
 *   • Demo: SPIRIT_VAULT_ALLOWED_TARGETS (env) is the approved non-prod allowlist,
 *     sourced INDEPENDENTLY of DATABASE_URL; the DATABASE_URL-derived ref must be
 *     on it, so a production URL cannot authorize itself by echoing its own ref.
 *   • Production: only with --production, and SPIRIT_VAULT_PROD_TARGET (env,
 *     typed by the operator) must equal the DATABASE_URL-derived ref. The pooler
 *     is refused — the import runs in one interactive transaction.
 *   • --confirm-target must ALSO equal that ref (a conscious, typed acknowledgement).
 *   • Refuses when NODE_ENV=production (the process, not the database).
 *
 * Re-running is safe for admin edits: rows update in place, but the venue's
 * curated fields (Why We Carry It, Sean's Notes, curator cue) are only filled when
 * the database has none — a value already there, e.g. one Sean wrote in admin, is
 * never overwritten. Admin edits to the shared dossier live in
 * VenueSpirit.overrides, which the import never touches.
 *
 * Idempotent, transactional, seed-first price history — see src/lib/spirit-vault/
 * import-spirits.ts. Reuses the merged transform + validate + loader (#137).
 */
import { prisma } from "../src/lib/prisma";
import { loadGuestRecords } from "../src/lib/spirit-vault/load-guest-records";
import {
  planImport,
  executeImport,
  createPrismaSpiritStore,
  type ImportPlan,
  type ImportReport,
} from "../src/lib/spirit-vault/import-spirits";

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return undefined;
  const eq = hit.indexOf("=");
  return eq >= 0 ? hit.slice(eq + 1) : "";
}
function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

/** Best-effort identity of the DB DATABASE_URL points at, for the confirm gate. */
function targetIdentity(dbUrl: string | undefined): { token: string; host: string } {
  if (!dbUrl) return { token: "", host: "" };
  let host = "";
  try {
    host = new URL(dbUrl).host;
  } catch {
    host = dbUrl;
  }
  // Supabase project ref appears as `postgres.<ref>` (pooler) or `db.<ref>.supabase.co`.
  const pooler = dbUrl.match(/postgres\.([a-z0-9]{16,})/i);
  const direct = host.match(/db\.([a-z0-9]{16,})\.supabase/i);
  const token = (pooler?.[1] || direct?.[1] || host).toLowerCase();
  return { token, host };
}

/** Supabase pooler URLs (transaction mode) — not safe for interactive transactions. */
/** True only for the direct Supabase host of `ref` on the default Postgres port. */
function isExactDirectHost(dbUrl: string | undefined, ref: string): boolean {
  if (!dbUrl || !ref) return false;
  try {
    const u = new URL(dbUrl);
    return u.hostname.toLowerCase() === `db.${ref}.supabase.co` && (u.port === "" || u.port === "5432");
  } catch {
    return false;
  }
}

function isPooledUrl(dbUrl: string | undefined): boolean {
  if (!dbUrl) return false;
  return /pooler\.supabase\.com/i.test(dbUrl) || /:6543(\/|$)/.test(dbUrl) || /pgbouncer=true/i.test(dbUrl);
}

function printReport(report: ImportReport) {
  const { totals } = report;
  console.log("\n───────────── Spirit Vault import report ─────────────");
  console.log(`mode:        ${report.dryRun ? "DRY RUN (no writes)" : "APPLIED"}`);
  if (report.dryRun) console.log("             counts below are PROJECTED (would-insert / would-update).");
  console.log(`restaurant:  ${report.restaurantId}`);
  console.log(
    `tenant:      ${report.tenantVerified ? "EXISTS ✓" : "NOT FOUND ✗ — projection is NOT executable (--apply would abort)"}`,
  );
  console.log(`records:     ${totals.records}  (published ${totals.published}, writable ${totals.writable})`);
  const line = (label: string, c: { inserted: number; updated: number; skipped: number }) =>
    console.log(`  ${label.padEnd(16)} inserted ${c.inserted}  updated ${c.updated}  skipped ${c.skipped}`);
  line("definitions", report.definitions);
  line("venue listings", report.venueListings);
  line("offers", report.offers);
  console.log(
    `  ${"price obs".padEnd(16)} inserted ${report.priceObservations.inserted}  skipped ${report.priceObservations.skipped}`,
  );

  if (report.validationFailures.length) {
    console.log(`\n⚠ validation failures (${report.validationFailures.length}) — NOT written:`);
    for (const f of report.validationFailures) {
      console.log(`  • ${f.slug}: ${f.errors.map((e) => `${e.field} (${e.message})`).join("; ")}`);
    }
  } else {
    console.log("\n✓ validation failures: none");
  }

  if (report.duplicateKeys.length) {
    console.log(`\n⚠ duplicate canonical keys (${report.duplicateKeys.length}) — later occurrence dropped:`);
    for (const d of report.duplicateKeys) {
      console.log(`  • ${d.kind} "${d.key}" collides across ${d.slugs.join(" / ")}`);
    }
  } else {
    console.log("✓ unresolved identities / duplicate keys: none");
  }
  console.log("──────────────────────────────────────────────────────\n");
}

/** DB-free preview: the most the importer WOULD do, with existence unverified. */
function printPlannedFallback(plan: ImportPlan, restaurantId: string) {
  const { totals } = plan;
  console.log("───────── Spirit Vault import — PLANNED (DB-free) ─────────");
  console.log(`restaurant:  ${restaurantId}  (existence NOT verified)`);
  console.log(`records:     ${totals.records}  (published ${totals.published}, writable ${totals.writable})`);
  console.log(`  would create OR update up to ${totals.writable} definitions / venue listings / offers`);
  console.log(`  would seed up to ${totals.writable} initial price observations (priced offers only)`);
  console.log(`  validation failures: ${plan.validationFailures.length}`);
  console.log(`  duplicate records dropped: ${plan.duplicateRecords} (${plan.duplicateKeys.length} key diagnostics)`);
  console.log("(insert-vs-update split needs a reachable DB; point at the demo target to project it.)");
  console.log("──────────────────────────────────────────────────────────\n");
}

/** Parse --expect=<records>/<published>. */
function parseExpect(v: string | undefined): { records: number; published: number } | null {
  const m = v?.match(/^(\d+)\/(\d+)$/);
  return m ? { records: Number(m[1]), published: Number(m[2]) } : null;
}

function assertPlanMatchesExpectation(
  plan: ImportPlan,
  expect: { records: number; published: number } | null,
) {
  const problems: string[] = [];
  if (!expect) {
    problems.push(
      `pass --expect=${plan.totals.records}/${plan.totals.published} (records/published from the dry run) to confirm the plan`,
    );
  } else {
    if (plan.totals.records !== expect.records)
      problems.push(`expected ${expect.records} records, got ${plan.totals.records}`);
    if (plan.totals.published !== expect.published)
      problems.push(`expected ${expect.published} published, got ${plan.totals.published}`);
  }
  if (plan.validationFailures.length)
    problems.push(`expected 0 validation failures, got ${plan.validationFailures.length}`);
  if (plan.duplicateKeys.length)
    problems.push(`expected 0 duplicate keys, got ${plan.duplicateKeys.length}`);
  if (problems.length) {
    console.error("\n✗ Plan does not match what you confirmed — refusing to apply:");
    for (const p of problems) console.error(`  • ${p}`);
    return false;
  }
  return true;
}

async function main() {
  const restaurantId = arg("restaurant");
  const apply = flag("apply");
  const requireDb = flag("require-db");
  const confirmTarget = arg("confirm-target");
  const production = flag("production");
  const expect = parseExpect(arg("expect"));

  if (!restaurantId) {
    console.error("Missing --restaurant=<restaurantId>. The tenant is never guessed.");
    process.exit(1);
  }

  // ── Pure planning stage (no DB) ──
  const records = loadGuestRecords();
  const plan = planImport(records);

  // ── DRY RUN (default): project the planned DB effect, write nothing ──
  if (!apply) {
    try {
      // Read-only projection against the selected tenant: reports would-insert
      // vs would-update by reading existing rows. Never writes.
      const report = await executeImport(createPrismaSpiritStore(prisma), plan, { restaurantId });
      printReport(report);
      if (!report.tenantVerified) {
        console.log(
          "DRY RUN complete — no writes. ⚠ The restaurant does not exist in this DB, so the\n" +
            "projection above is NOT executable: --apply would abort. Fix --restaurant, then re-run.",
        );
        if (requireDb) {
          await prisma.$disconnect();
          process.exit(1);
        }
      } else {
        console.log(
          "DRY RUN complete — no database writes. Counts are the projected effect against this DB.\n" +
            "Re-run with --apply (and the target guards) to write.",
        );
      }
    } catch (dbErr) {
      // DB-free fallback: the database was unreachable (e.g. tables not migrated
      // here). Report PLANNED totals and state clearly that nothing was verified.
      console.warn(`\n⚠ Could not read the database (${(dbErr as Error).message}).`);
      console.warn("Falling back to PLANNED counts — tenant/target existence NOT verified.\n");
      printPlannedFallback(plan, restaurantId);
      if (requireDb) {
        console.error("--require-db was passed, so this dry-run is not acceptable for operator apply.");
        await prisma.$disconnect();
        process.exit(1);
      }
    }
    await prisma.$disconnect();
    return;
  }

  // ── APPLY: every guard must pass ──
  if (!assertPlanMatchesExpectation(plan, expect)) {
    await prisma.$disconnect();
    process.exit(1);
  }

  if (process.env.NODE_ENV === "production") {
    console.error("Refusing to apply with NODE_ENV=production.");
    await prisma.$disconnect();
    process.exit(1);
  }

  const target = targetIdentity(process.env.DATABASE_URL);
  if (!target.token) {
    console.error("Cannot determine the DATABASE_URL target — refusing to write to an unverifiable database.");
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log(`\nDATABASE_URL target host: ${target.host}`);
  console.log(`DATABASE_URL target ref:  ${target.token}`);

  if (production) {
    // Production is authorized ONLY by an operator-typed ref (env), never by
    // DATABASE_URL itself, plus the typed --confirm-target below.
    const prodRef = (process.env.SPIRIT_VAULT_PROD_TARGET ?? "").trim().toLowerCase();
    if (!prodRef) {
      console.error(
        "\nRefusing to apply: --production needs SPIRIT_VAULT_PROD_TARGET set to the production\n" +
          "Supabase project ref (typed by you, not derived from DATABASE_URL).",
      );
      await prisma.$disconnect();
      process.exit(1);
    }
    if (prodRef !== target.token) {
      console.error(
        `\nRefusing to apply: DATABASE_URL points at "${target.token}", not the production ref "${prodRef}".`,
      );
      await prisma.$disconnect();
      process.exit(1);
    }
    // Authorize on the HOST, not on anything else in the URL: a direct Supabase
    // connection must be exactly db.<prodRef>.supabase.co on the default port.
    if (!isExactDirectHost(process.env.DATABASE_URL, prodRef)) {
      console.error(
        `\nRefusing to apply: DATABASE_URL host must be exactly db.${prodRef}.supabase.co (port 5432).\n` +
          `Got "${target.host}". Run with DATABASE_URL="$DIRECT_URL".`,
      );
      await prisma.$disconnect();
      process.exit(1);
    }
    if (isPooledUrl(process.env.DATABASE_URL)) {
      console.error(
        "\nRefusing to apply: DATABASE_URL is the pooled connection. The import runs in one\n" +
          "interactive transaction, which the pooler can break. Run with DATABASE_URL=\"$DIRECT_URL\".",
      );
      await prisma.$disconnect();
      process.exit(1);
    }
    console.log("Mode:                     PRODUCTION");
  } else {
    // The non-production allowlist is the authority — sourced INDEPENDENTLY of
    // DATABASE_URL (env SPIRIT_VAULT_ALLOWED_TARGETS), so a production URL cannot
    // authorize itself just by echoing its own ref. NODE_ENV describes the process,
    // never the database, so it is not trusted for this.
    const allowlist = (process.env.SPIRIT_VAULT_ALLOWED_TARGETS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (allowlist.length === 0) {
      console.error(
        "\nRefusing to apply: no approved non-production targets configured.\n" +
          "Set SPIRIT_VAULT_ALLOWED_TARGETS to the approved non-prod project ref(s) (comma-separated).\n" +
          "This allowlist is deliberately NOT derived from DATABASE_URL. For production, use --production.",
      );
      await prisma.$disconnect();
      process.exit(1);
    }
    if (!allowlist.includes(target.token)) {
      console.error(
        `\nRefusing to apply: DATABASE_URL target "${target.token}" is NOT in the approved\n` +
          `non-production allowlist [${allowlist.join(", ")}]. Point at an approved DB or fix the allowlist.`,
      );
      await prisma.$disconnect();
      process.exit(1);
    }
  }
  // Second, conscious acknowledgement: the operator must type the ref too.
  if (confirmTarget == null || confirmTarget.toLowerCase() !== target.token) {
    console.error(
      `\nRefusing to apply: also pass --confirm-target=${target.token} to acknowledge THIS database.`,
    );
    await prisma.$disconnect();
    process.exit(1);
  }

  // Tenant must exist — never guess or create it.
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: { id: true, name: true },
  });
  if (!restaurant) {
    console.error(`Restaurant ${restaurantId} does not exist in this database. Aborting.`);
    await prisma.$disconnect();
    process.exit(1);
  }
  console.log(`Applying to restaurant: ${restaurant.name} (${restaurant.id})`);

  const report = await executeImport(createPrismaSpiritStore(prisma), plan, {
    restaurantId,
    apply: true,
  });
  printReport(report);
  console.log("APPLY complete.");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("\nImport failed — the transaction was rolled back; no partial rows were written.");
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
