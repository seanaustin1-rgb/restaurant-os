/**
 * Public guest vault, served dynamically from the canonical Spirit Vault tables.
 *
 * Reuses the proven static engine (`docs/spirit-vault/spirit-vault-prototype.html`)
 * and swaps only its data script for a DB-generated payload.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { buildVaultPayloadScript } from "@/lib/spirit-vault/vault-payload";
import { resolveVaultAccess } from "@/lib/spirit-vault/vault-access";
import { currentVisit } from "@/lib/spirit-vault/visit.server";
import { visitAccountsEnabled, readVisitActivity, visitRef } from "@/lib/spirit-vault/visit";
import { visitEngineScript } from "@/lib/spirit-vault/visit-engine";
import { publicLandingHtml, shelfGroups, type LandingNotice, type ShelfGroup } from "@/lib/spirit-vault/public-landing";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ENGINE_PATH = join(process.cwd(), "docs/spirit-vault/spirit-vault-prototype.html");
const DATA_SCRIPT_TAG = '<script src="spirit-vault-data.js"></script>';
const TOPBAR_SLOT = "<!--VAULT_TOPBAR_LINK-->";
const VAULT_RESTAURANT_ID = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();

export async function GET(req: Request) {
  if (!VAULT_RESTAURANT_ID) {
    return new Response("Spirit Vault restaurant is not configured.", { status: 503 });
  }

  const url = new URL(req.url);
  // A code in the address bar would travel with any shared link. Hand it to the
  // /v/<code> entry point, which sets the access cookie and returns to clean /vault.
  const k = url.searchParams.get("k")?.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (k) return Response.redirect(new URL(`/v/${k}`, url.origin), 303);
  const { userId } = await auth();
  const access = await resolveVaultAccess({
    restaurantId: VAULT_RESTAURANT_ID,
    providedCode: null,
    clerkUserId: userId,
  });
  if (!access.allowed) {
    const gate = url.searchParams.get("gate");
    const notice: LandingNotice = gate === "expired" ? "expired" : gate === "visit-expired" ? "visit-expired" : "none";
    // An ended visit shows its code so the bartender can add the extra hour.
    let ref: string | undefined;
    if (notice === "visit-expired") {
      try { const v = await currentVisit(VAULT_RESTAURANT_ID, false, userId); if (v) ref = visitRef(v.id); } catch { ref = undefined; }
    }
    // Public shelf: names and categories of published bottles only. No offers or
    // prices are selected. A failed read just hides the shelf.
    let shelf: ShelfGroup[] = [];
    try {
      const rows = await prisma.venueSpirit.findMany({
        where: { restaurantId: VAULT_RESTAURANT_ID, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" },
        select: { definition: { select: { category: true, displayName: true, brand: true, expression: true } } },
        orderBy: { slug: "asc" },
      });
      shelf = shelfGroups(rows.map(r => ({
        category: r.definition.category,
        name: r.definition.displayName ?? [r.definition.brand, r.definition.expression].filter(Boolean).join(" "),
      })));
    } catch { shelf = []; }
    return new Response(publicLandingHtml({ notice, accountsEnabled: visitAccountsEnabled(), shelf, visitRef: ref }), {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }

  const listings = await prisma.venueSpirit.findMany({
    where: {
      restaurantId: VAULT_RESTAURANT_ID,
      recordStatus: "PUBLISHED",
      publicationStatus: "PUBLISHED",
    },
    include: {
      definition: true,
      offers: {
        where: { isPrimary: true },
        orderBy: { updatedAt: "desc" },
        take: 1,
      },
    },
    orderBy: { slug: "asc" },
  });

  // Keep guest browsing available during the operator-managed photo migration.
  const versions = new Map<string, { version: string }>();
  if (listings.length) {
    try {
      const photos = await prisma.vaultFrontPhoto.findMany({
        where: { restaurantId: VAULT_RESTAURANT_ID, venueSpiritId: { in: listings.map(b => b.id) } },
        select: { venueSpiritId: true, version: true },
      });
      for (const photo of photos) versions.set(photo.venueSpiritId, { version: photo.version });
    } catch (err) {
      if ((err as { code?: string }).code !== "P2021") throw err;
    }
  }
  const payload = buildVaultPayloadScript(listings.map(b => ({ ...b, frontPhoto: versions.get(b.id) })));
  const engine = readFileSync(ENGINE_PATH, "utf8");
  if (!engine.includes(DATA_SCRIPT_TAG)) {
    return new Response("Vault engine template is missing its data-script tag.", { status: 500 });
  }
  let html = engine.replace(DATA_SCRIPT_TAG, `<script>${payload}</script>`);
  if (visitAccountsEnabled()) {
    const visit = await currentVisit(VAULT_RESTAURANT_ID, true, userId);
    if (visit) html = html.replace("</body>", visitEngineScript(visit.expiresAt.toISOString(), readVisitActivity(visit.activity).favorites.map(b => b.slug), visitRef(visit.id)) + "</body>");
    else html = html.replace(TOPBAR_SLOT, '<a href="/vault/account" style="color:#edc99c;font:600 14px system-ui;padding:12px 0">My history</a>');
  }

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
