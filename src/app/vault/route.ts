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
import { visitAccountsEnabled, readVisitActivity } from "@/lib/spirit-vault/visit";
import { visitEngineScript } from "@/lib/spirit-vault/visit-engine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ENGINE_PATH = join(process.cwd(), "docs/spirit-vault/spirit-vault-prototype.html");
const DATA_SCRIPT_TAG = '<script src="spirit-vault-data.js"></script>';
const TOPBAR_SLOT = "<!--VAULT_TOPBAR_LINK-->";
const VAULT_RESTAURANT_ID = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();

// Minimal standalone gate for the engine landing (it serves raw HTML, not a React
// page, so it can't render <VaultGate/>). Mirrors its copy and posts to /v/<code>.
function gateHtml(expired: boolean, visitExpired = false): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Spirit Vault — Echo’s Reserve</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B0D0B;color:#ECE1CB;
    font-family:ui-sans-serif,system-ui,-apple-system,'DM Sans',sans-serif;padding:24px;text-align:center}
  .w{max-width:26rem}
  .k{font-family:ui-monospace,'Space Mono',monospace;font-size:11px;letter-spacing:.28em;text-transform:uppercase;color:#C8873A}
  h1{font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:2rem;margin:.6rem 0 0}
  p{color:#9c876a;font-size:.9rem;line-height:1.5;margin:.8rem 0 0}
  form{margin-top:1.8rem;display:flex;gap:.5rem}
  input{flex:1;background:transparent;border:1px solid #3a3730;border-radius:8px;padding:.6rem;color:#ECE1CB;text-align:center;
    font-family:ui-monospace,monospace;font-size:1.1rem;letter-spacing:.2em;text-transform:uppercase}
  input:focus{outline:none;border-color:#C8873A}
  button{background:#ECE1CB;color:#0B0D0B;border:0;border-radius:8px;padding:.6rem 1rem;font-family:ui-monospace,monospace;font-size:.9rem;cursor:pointer}
  .fine{margin-top:1.4rem;font-size:.75rem}
  .steps{text-align:left;margin:1.4rem 0 0;padding-left:1.2rem;color:#ECE1CB;font-size:.95rem;line-height:1.5}
  .steps li{margin:.5rem 0}
  input,button{min-height:48px}
</style></head><body><div class="w">
  <div class="k">Echo’s Reserve · Spirit Vault</div>
  <h1>${visitExpired ? "Your four-hour visit has ended" : expired ? "That code has expired" : "Welcome to the Vault"}</h1>
  <p>${visitExpired || expired ? "Scan today’s QR code again to keep exploring." : "Browse every bottle behind the bar and build a tasting flight from your seat."}</p>
  <ol class="steps">
    <li><strong>Scan the QR code</strong> on today’s table card with your phone’s camera.</li>
    <li>No card nearby? <strong>Ask your bartender</strong> for today’s code and enter it below.</li>
  </ol>
  <form onsubmit="event.preventDefault();var c=this.c.value.toUpperCase().replace(/[^0-9A-Z]/g,'');if(c.length>=4)location.href='/v/'+c;">
    <input name="c" aria-label="Today’s code" placeholder="Today’s code" autocapitalize="characters" autocomplete="off" spellcheck="false"/>
    <button type="submit">Open</button>
  </form>
  <p class="fine">${visitAccountsEnabled() ? "Codes open a four-hour visit. " : "Codes change daily. "}<a href="/vault/join" style="color:#C8873A;text-decoration:underline">${visitAccountsEnabled() ? "Sign in to see your tasting history" : "Member sign-in"}</a></p>
</div></body></html>`;
}

export async function GET(req: Request) {
  if (!VAULT_RESTAURANT_ID) {
    return new Response("Spirit Vault restaurant is not configured.", { status: 503 });
  }

  const url = new URL(req.url);
  const { userId } = await auth();
  const access = await resolveVaultAccess({
    restaurantId: VAULT_RESTAURANT_ID,
    providedCode: url.searchParams.get("k"),
    clerkUserId: userId,
  });
  if (!access.allowed) {
    return new Response(gateHtml(url.searchParams.get("gate") === "expired", url.searchParams.get("gate") === "visit-expired"), {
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
