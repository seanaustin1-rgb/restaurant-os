/**
 * Public guest vault, served dynamically from the canonical Spirit Vault tables.
 *
 * Reuses the proven static engine (`docs/spirit-vault/spirit-vault-prototype.html`)
 * and swaps only its data script for a DB-generated payload.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chooseKey, whiskeyFirst, readVaultExperience, REVEAL_COOKIE, type GuideBottle } from "@/lib/spirit-vault/guest-experience";
import { guestExperienceHtml } from "@/lib/spirit-vault/guest-experience-html";
import { bottleFromListing } from "@/lib/spirit-vault/flight-bottle";
import { venueDateKey } from "@/lib/spirit-vault/day-code";
import { cookies } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { buildVaultPayloadScript, listingToVaultRecord } from "@/lib/spirit-vault/vault-payload";
import { redirectCodeOutOfUrl } from "@/lib/spirit-vault/credential-url";
import { resolveVaultAccess } from "@/lib/spirit-vault/vault-access";
import { currentVisit } from "@/lib/spirit-vault/visit.server";
import { visitAccountsEnabled, readVisitActivity } from "@/lib/spirit-vault/visit";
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
  const redirect = redirectCodeOutOfUrl(url);
  if (redirect) return redirect;
  const { userId } = await auth();
  const access = await resolveVaultAccess({
    restaurantId: VAULT_RESTAURANT_ID,
    clerkUserId: userId,
  });
  if (!access.allowed) {
    const gate = url.searchParams.get("gate");
    const notice: LandingNotice = gate === "expired" ? "expired" : gate === "visit-expired" ? "visit-expired" : "none";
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
    return new Response(publicLandingHtml({ notice, accountsEnabled: visitAccountsEnabled(), shelf,
      artwork: existsSync(join(process.cwd(), "public", "spirit-vault", "echo-reserve-artwork.webp")) }), {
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
  let html = engine.replace(DATA_SCRIPT_TAG, () => `<script>${payload}</script>`)
    .replace("</head>", '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&amp;family=Libre+Caslon+Text:wght@400;700&amp;display=swap"></head>');
  const visit = visitAccountsEnabled() ? await currentVisit(VAULT_RESTAURANT_ID, true, userId) : null;
  const scanned = cookies().get(REVEAL_COOKIE)?.value === "1";
  const reveal = scanned && (access.via === "day-code" || !!visit && !readVisitActivity(visit.activity).revealSeen);
  const guide: GuideBottle[] = listings.flatMap(listing => {
    const bottle = bottleFromListing(listing);
    return bottle ? [{ slug: bottle.slug, name: bottle.name, category: bottle.category, flavor: bottle.flavor,
      available: true, recordStatus: listing.recordStatus, publicationStatus: listing.publicationStatus }] : [];
  });
  let shelfBottles: { slug: string; name: string }[] = [];
  let key: string | undefined;
  if (reveal && listings.length) {
    const config = await prisma.moduleConfig.findUnique({
      where: { restaurantId_moduleKey: { restaurantId: VAULT_RESTAURANT_ID, moduleKey: "spiritVault" } },
      select: { settings: true },
    }).catch(() => null);
    const settings = readVaultExperience(config?.settings);
    const choices = whiskeyFirst(listings.map(listing => ({ slug: listing.slug, category: listing.definition.category,
      name: String(listingToVaultRecord(listing).name) })));
    const chosen = chooseKey(choices, settings.featuredSlug, settings.allocatedSlugs);
    key = chosen?.slug;
    const shelf = choices.slice(0, 16);
    if (chosen && !shelf.includes(chosen)) shelf.splice(15, 1, chosen);
    shelfBottles = shelf.map(({ slug, name }) => ({ slug, name }));
  }
  html = html.replace("</body>", () => guestExperienceHtml(guide, shelfBottles, key,
    visit ? "visit:" + VAULT_RESTAURANT_ID + ":" + visit.expiresAt.toISOString() : VAULT_RESTAURANT_ID + ":" + venueDateKey()) + "</body>");
  if (visitAccountsEnabled()) {
    if (visit) html = html.replace("</body>", visitEngineScript(visit.expiresAt.toISOString(), readVisitActivity(visit.activity).favorites.map(b => b.slug)) + "</body>");
    else html = html.replace(TOPBAR_SLOT, '<a href="/vault/account" style="color:#edc99c;font:600 14px system-ui;padding:12px 0">My history</a>');
  }

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
