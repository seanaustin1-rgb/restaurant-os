/**
 * Bring Vault pour prices in line with Toast (Toast is the price source of truth).
 * Design: docs/spirit-vault/AUDIT-FIX-DESIGN-2026-12-22.md, A4.
 *
 * It only changes SpiritPour.priceUsd (plus its provenance and one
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
 * LINKING (run first if many pours show "no Toast item" or "no longer on the menu"):
 *
 *   Propose links — writes spirit-vault-links.csv in this folder, changes nothing:
 *   ... spirit-vault-toast-price-sync.ts --restaurant=<restaurantId> --links
 *
 *   Open the CSV (Excel is fine). Rows marked "exact" come pre-approved (Y); check
 *   "likely" rows and type Y to accept; for "unsure" rows paste the right Toast GUID
 *   into toast_guid and type Y, or leave approve blank to skip. Save as CSV.
 *
 *   Save approved links (same production guards as --apply; --expect = number of Y rows):
 *   ... --restaurant=<restaurantId> --apply-links=spirit-vault-links.csv --production --expect=<Y rows> --confirm-target=<prod-ref>
 *
 *   It only sets each approved pour's Toast item. Prices change only in the normal
 *   --apply step afterwards, which you check again first.
 *
 * Guards: --apply needs --production, SPIRIT_VAULT_PROD_TARGET (typed by you),
 * --confirm-target equal to it, a DATABASE_URL that is that project's direct or
 * session-pooler connection, and --expect equal to the changes it would make now.
 * Refuses under NODE_ENV=production. All writes run in one transaction.
 */
import { prisma } from "../src/lib/prisma";
import { classifySupabaseTarget } from "../src/lib/spirit-vault/prod-target";
import { pullEchoSpiritBottles } from "../src/lib/spirit-vault/toast-pull";
import { toastFetch } from "../src/lib/integrations/toast/client";
import { writeFileSync, readFileSync } from "node:fs";
import { planPriceSync, planLinks, type OfferRow, type PriceSyncPlan } from "../src/lib/spirit-vault/price-sync";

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
  list("Toast spirit items not linked to any Vault pour", p.toastWithoutOffer.map((t) => `${t.name} (${t.guid})`));
  console.log("────────────────────────────────────────────\n");
}

async function prodGuards() {
  if (process.env.NODE_ENV === "production") await fail("Refusing to apply with NODE_ENV=production.");
  if (!flag("production")) await fail("--apply needs --production (this tool only fixes the live Vault).");
  const prodRef = (process.env.SPIRIT_VAULT_PROD_TARGET ?? "").trim().toLowerCase();
  if (!prodRef) await fail("Set SPIRIT_VAULT_PROD_TARGET to the production Supabase ref (typed by you).");
  if ((arg("confirm-target") ?? "").trim().toLowerCase() !== prodRef)
    await fail("--confirm-target must equal SPIRIT_VAULT_PROD_TARGET.");
  const kind = classifySupabaseTarget(process.env.DATABASE_URL, prodRef);
  if (kind !== "direct" && kind !== "session-pooler")
    await fail(`DATABASE_URL is ${kind}; use the direct or session-pooler (5432) connection for ${prodRef}.`);
}

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = ""; if (row.some((c) => c !== "")) rows.push(row); row = [];
    } else cell += ch;
  }
  row.push(cell); if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

type Grp = { name?: string; menuItems?: { name?: string; guid?: string }[]; menuGroups?: Grp[] };

/** --groups: list every Toast menu section with its item count and a few names (read-only). */
async function printGroups(findGuids: Set<string>) {
  const data = await toastFetch<{ menus?: { name?: string; menuGroups?: Grp[] }[] }>("/menus/v2/menus");
  const found = new Map<string, string>();
  const walk = (g: Grp, trail: string[]) => {
    const here = [...trail, g.name ?? "(unnamed)"];
    const items = g.menuItems ?? [];
    if (items.length)
      console.log(`  ${here.join(" › ")}  (${items.length})  e.g. ${items.slice(0, 3).map((i) => i.name).join(", ")}`);
    for (const i of items) if (i.guid && findGuids.has(i.guid)) found.set(i.guid, here.join(" › "));
    for (const sub of g.menuGroups ?? []) walk(sub, here);
  };
  console.log("\n──────── Toast menu sections ────────");
  for (const m of data.menus ?? []) for (const g of m.menuGroups ?? []) walk(g, [m.name ?? "(menu)"]);
  console.log(`\nOf the ${findGuids.size} Vault links marked "no longer on the menu", ${found.size} were found anywhere in Toast:`);
  for (const where of new Set(found.values())) console.log(`  • ${where}`);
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

  const toast = await pullEchoSpiritBottles(); // Echos Spirits menu only (Sean, Dec 22)
  const plan = planPriceSync(offers, toast);
  printPlan(plan);

  if (flag("groups")) {
    await printGroups(new Set(plan.guidNotInToast.map((o) => o.toastItemGuid!).filter(Boolean)));
    await prisma.$disconnect();
    return;
  }

  const needsLink = [...plan.noGuid, ...plan.guidNotInToast];

  if (flag("links")) {
    const proposals = planLinks(needsLink, plan.toastWithoutOffer);
    const header = ["offer_id", "vault_bottle", "pour", "vault_price", "toast_guid", "toast_name", "toast_price", "confidence", "note", "approve"];
    const pourOf = new Map(needsLink.map((o) => [o.id, o]));
    const lines = [header.join(",")];
    for (const p of proposals) {
      const o = pourOf.get(p.offerId)!;
      lines.push([p.offerId, p.bottle, o.pourLabel, o.priceUsd, p.toastGuid, p.toastName, p.toastPrice, p.confidence, p.note, p.confidence === "exact" ? "Y" : ""].map(csvCell).join(","));
    }
    lines.push("");
    lines.push(csvCell("--- Toast items not linked to any Vault pour (copy a GUID from here into an unsure row) ---"));
    for (const t of plan.toastWithoutOffer) lines.push(["", "", "", "", t.guid, t.name, t.priceUsd, "", "", ""].map(csvCell).join(","));
    writeFileSync("spirit-vault-links.csv", lines.join("\r\n"), "utf8");
    const count = (c: string) => proposals.filter((p) => p.confidence === c).length;
    console.log(`Link proposals for ${proposals.length} pours: exact ${count("exact")}, likely ${count("likely")}, unsure ${count("unsure")}.`);
    console.log("Wrote spirit-vault-links.csv — review it, then run --apply-links. Nothing was written to the database.");
    await prisma.$disconnect();
    return;
  }

  const linkFile = arg("apply-links");
  if (linkFile) {
    const rows = parseCsv(readFileSync(linkFile, "utf8"));
    const head = rows.shift() ?? [];
    const col = (n: string) => head.indexOf(n);
    const [cId, cGuid, cOk, cBottle] = [col("offer_id"), col("toast_guid"), col("approve"), col("vault_bottle")];
    if (cId < 0 || cGuid < 0 || cOk < 0) await fail("That file isn't a links CSV from --links.");
    // --relink: the file is the full truth for its approved rows, even over existing links
    // (used to repair links written from a mis-sorted file). Any pour currently holding one
    // of these Toast items, or listed in the file, is cleared first, then set from the file.
    const relink = flag("relink");
    const eligible = new Set(relink ? offers.map((o) => o.id) : needsLink.map((o) => o.id));
    const toastGuids = new Set(relink ? toast.map((t) => t.guid) : plan.toastWithoutOffer.map((t) => t.guid));
    const allApproved = rows.filter((r) => r[cId] && /^y(es)?$/i.test((r[cOk] ?? "").trim()));
    // Rows already linked to exactly this Toast item (an earlier run) are done; skip them.
    const current = new Map(offers.map((o) => [o.id, o.toastItemGuid]));
    const done = relink ? [] : allApproved.filter((r) => current.get(r[cId]) === (r[cGuid] ?? "").trim());
    const approved = allApproved.filter((r) => !done.includes(r));
    const problems: string[] = [];
    const seen = new Set<string>();
    const seenOffer = new Set<string>();
    const oldGuid = new Map<string, string | null>(offers.map((o) => [o.id, o.toastItemGuid]));
    for (const r of approved) {
      if (seenOffer.has(r[cId])) problems.push(`${r[cBottle]}: approved twice`);
      seenOffer.add(r[cId]);
      const guid = (r[cGuid] ?? "").trim();
      if (!current.has(r[cId])) problems.push(`${r[cBottle]}: not a pour in this restaurant`);
      else if (!eligible.has(r[cId])) problems.push(`${r[cBottle]}: already linked to a different Toast item (${current.get(r[cId])})`);
      else if (!guid) problems.push(`${r[cBottle]}: approved but no toast_guid`);
      else if (!toastGuids.has(guid)) problems.push(`${r[cBottle]}: ${guid} isn't a free Toast spirit item right now`);
      else if (seen.has(guid)) problems.push(`${r[cBottle]}: ${guid} is approved for two pours`);
      seen.add(guid);
    }
    console.log(`Approved in file: ${allApproved.length} (already linked: ${done.length}, new: ${approved.length})`);
    if (!approved.length) {
      console.log("Nothing new to link.");
      await prisma.$disconnect();
      return;
    }
    if (problems.length) await fail(`Fix these rows first, nothing was written:\n  • ${problems.join("\n  • ")}`);
    await prodGuards();
    const expectLinks = Number(arg("expect"));
    if (expectLinks !== approved.length) await fail(`--expect must equal the ${approved.length} new links.`);
    await prisma.$transaction(async (tx) => {
      if (relink) {
        const guids = approved.map((r) => r[cGuid].trim());
        await tx.spiritPour.updateMany({
          where: {
            restaurantId: restaurantId!,
            OR: [{ id: { in: approved.map((r) => r[cId]) } }, { toastItemGuid: { in: guids } }],
          },
          data: { toastItemGuid: null },
        });
        for (const r of approved) oldGuid.set(r[cId], null);
      }
      for (const r of approved) {
        const res = await tx.spiritPour.updateMany({
          where: { id: r[cId], restaurantId: restaurantId!, toastItemGuid: oldGuid.get(r[cId]) ?? null },
          data: { toastItemGuid: r[cGuid].trim() },
        });
        if (res.count !== 1) throw new Error(`${r[cBottle]} changed since the check; nothing was written.`);
      }
    }, { maxWait: 20_000, timeout: 180_000 }); // hundreds of rows over the network
    console.log(`✓ Linked ${approved.length} pours to Toast. Next: run the check again (no flags) to see the price changes.`);
    await prisma.$disconnect();
    return;
  }

  if (!flag("apply")) {
    console.log("DRY RUN — nothing written. To apply, use the run line in this script's header");
    console.log(`with --expect=${plan.changes.length}.`);
    await prisma.$disconnect();
    return;
  }

  // ── APPLY guards ──
  await prodGuards();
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
  }, { maxWait: 20_000, timeout: 180_000 });
  console.log(`✓ Updated ${plan.changes.length} prices from Toast (${provenance}).`);
  console.log("Next: rebuild the house flights in admin, then reprint the spirits menu.");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
