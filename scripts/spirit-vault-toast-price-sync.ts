/**
 * Bring Vault pour prices in line with Toast (Toast is the price source of truth).
 * Design: docs/spirit-vault/AUDIT-FIX-DESIGN-2026-12-22.md, A4.
 *
 * It only changes SpiritPour.priceUsd (plus its provenance, sync time and one
 * SpiritPriceObservation per change) on offers whose Toast GUID matches and whose
 * pour size agrees. Availability, publication, knowledge fields and flights are
 * never touched. Everything it won't change is listed for you to look at.
 *
 * Step 1, DRY RUN (reads Toast and the DB, writes nothing). Note the number of
 * price changes it prints; step 2 makes you type it back.
 *
 *   npx dotenv -e .env.local -o -- bash -c 'DATABASE_URL="$DIRECT_URL" npx tsx scripts/spirit-vault-toast-price-sync.ts --restaurant=<restaurantId>'
 *
 * Step 2, APPLY to production. Sean runs this himself; Claude never does:
 *
 *   SPIRIT_VAULT_PROD_TARGET=<prod-ref> \
 *   npx dotenv -e .env.local -o -- bash -c 'DATABASE_URL="$DIRECT_URL" npx tsx scripts/spirit-vault-toast-price-sync.ts --restaurant=<restaurantId> --apply --production --expect=<changes> --confirm-target=<prod-ref>'
 *
 * Guards: --apply needs --production, SPIRIT_VAULT_PROD_TARGET (typed by you),
 * --confirm-target equal to it, a DATABASE_URL that is that project's direct or
 * session-pooler connection, and --expect equal to the changes it would make now.
 * Refuses under NODE_ENV=production. All writes run in one transaction.
 */
import { prisma } from "../src/lib/prisma";
import { classifySupabaseTarget } from "../src/lib/spirit-vault/prod-target";
import { pullToastBottles } from "../src/lib/spirit-vault/toast-pull";
import { planPriceSync, type OfferRow, type PriceSyncPlan } from "../src/lib/spirit-vault/price-sync";

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return undefined;
  const eq = hit.indexOf("=");
  return eq >= 0 ? hit.slice(eq + 1) : "";
}
const flag = (name: string) => process.argv.includes(`--${name}`);
const money = (n: number | null) => (n == null ? "—" : `$${n.toFixed(2)}`);

async function fail(msg: string): Promise<never> {
  console.error(`\n✗ ${msg}`);
  await prisma.$disconnect();
  process.exit(1);
}

function printPlan(p: PriceSyncPlan) {
  console.log("\n──────── Vault ↔ Toast price check ────────");
  console.log(`price changes:   ${p.changes.length}`);
  console.log(`already correct: ${p.unchanged}`);
  if (p.changes.length) {
    console.log("\nbottle | pour | Vault | Toast | difference");
    for (const c of p.changes) {
      const d = c.diff == null ? "new" : `${c.diff > 0 ? "+" : ""}${c.diff.toFixed(2)}`;
      console.log(`  ${c.bottle} | ${c.pour} | ${money(c.vaultPrice)} | ${money(c.toastPrice)} | ${d}`);
    }
  }
  const list = (title: string, rows: string[]) => {
    if (!rows.length) return;
    console.log(`\n⚠ ${title} (${rows.length}) — not changed:`);
    for (const r of rows) console.log(`  • ${r}`);
  };
  list(
    "pour size differs from Toast",
    p.pourMismatches.map((m) => `${m.bottle}: Vault ${m.offerPourOz} oz, Toast "${m.toastName}"`),
  );
  list("offers with no Toast item", p.noGuid.map((o) => `${o.bottle} (${o.pourLabel ?? "?"})`));
  list("Toast item no longer on the menu", p.guidNotInToast.map((o) => `${o.bottle} (${o.pourLabel ?? "?"})`));
  list("Toast item has no price", p.toastPriceMissing.map((o) => `${o.bottle} (${o.pourLabel ?? "?"})`));
  console.log(`\nToast spirit items not linked to any Vault pour: ${p.toastWithoutOffer.length}`);
  console.log("────────────────────────────────────────────\n");
}

async function main() {
  const restaurantId = arg("restaurant");
  if (!restaurantId) await fail("Missing --restaurant=<restaurantId>. The tenant is never guessed.");
  const restaurant = await prisma.restaurant.findUnique({ where: { id: restaurantId! }, select: { id: true } });
  if (!restaurant) await fail(`Restaurant ${restaurantId} not found in this database.`);

  const rows = await prisma.spiritPour.findMany({
    where: { restaurantId: restaurantId! },
    select: {
      id: true,
      toastItemGuid: true,
      pourSizeOz: true,
      pourLabel: true,
      priceUsd: true,
      venueSpirit: { select: { slug: true, definition: { select: { displayName: true } } } },
    },
  });
  const offers: OfferRow[] = rows.map((r) => ({
    id: r.id,
    toastItemGuid: r.toastItemGuid,
    pourSizeOz: r.pourSizeOz == null ? null : Number(r.pourSizeOz),
    pourLabel: r.pourLabel,
    priceUsd: r.priceUsd == null ? null : Number(r.priceUsd),
    bottle: r.venueSpirit.definition.displayName ?? r.venueSpirit.slug,
  }));

  const toast = await pullToastBottles();
  const plan = planPriceSync(offers, toast);
  printPlan(plan);

  if (!flag("apply")) {
    console.log("DRY RUN — nothing written. To apply, use the run line in this script's header");
    console.log(`with --expect=${plan.changes.length}.`);
    await prisma.$disconnect();
    return;
  }

  // ── APPLY guards ──
  if (process.env.NODE_ENV === "production") await fail("Refusing to apply with NODE_ENV=production.");
  if (!flag("production")) await fail("--apply needs --production (this tool only fixes the live Vault).");
  const prodRef = (process.env.SPIRIT_VAULT_PROD_TARGET ?? "").trim().toLowerCase();
  if (!prodRef) await fail("Set SPIRIT_VAULT_PROD_TARGET to the production Supabase ref (typed by you).");
  if ((arg("confirm-target") ?? "").trim().toLowerCase() !== prodRef)
    await fail("--confirm-target must equal SPIRIT_VAULT_PROD_TARGET.");
  const kind = classifySupabaseTarget(process.env.DATABASE_URL, prodRef);
  if (kind !== "direct" && kind !== "session-pooler")
    await fail(`DATABASE_URL is ${kind}; use the direct or session-pooler (5432) connection for ${prodRef}.`);
  const expect = Number(arg("expect"));
  if (!Number.isInteger(expect) || expect !== plan.changes.length)
    await fail(`--expect must equal the ${plan.changes.length} changes found now (got "${arg("expect") ?? ""}").`);
  if (!plan.changes.length) {
    console.log("Nothing to change.");
    await prisma.$disconnect();
    return;
  }

  const now = new Date();
  const provenance = `Toast ${now.toISOString().slice(0, 10)}`;
  await prisma.$transaction(async (tx) => {
    for (const c of plan.changes) {
      // Only if the row is still what the dry run saw; otherwise roll everything back.
      const res = await tx.spiritPour.updateMany({
        where: {
          id: c.offerId,
          restaurantId: restaurantId!,
          toastItemGuid: c.toastItemGuid,
          pourSizeOz: c.pourSizeOz,
          priceUsd: c.vaultPrice,
        },
        data: {
          priceUsd: c.toastPrice,
          priceProvenance: provenance,
          priceIsTemporary: false,
          commerceSource: "TOAST",
          syncedAt: now,
        },
      });
      if (res.count !== 1) throw new Error(`${c.bottle} (${c.pour}) changed since the check; nothing was written. Re-run the dry run.`);
      await tx.spiritPriceObservation.create({
        data: {
          restaurantId: restaurantId!,
          offerId: c.offerId,
          priceUsd: c.toastPrice,
          observedAt: now,
          source: "TOAST",
          provenance,
        },
      });
    }
  });
  console.log(`✓ Updated ${plan.changes.length} prices from Toast (${provenance}).`);
  console.log("Next: rebuild the house flights in admin, then reprint the spirits menu.");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
