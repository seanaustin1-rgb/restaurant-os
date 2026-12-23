import { auth } from "@clerk/nextjs/server";
import { currentVisit, recordVisitActivity } from "@/lib/spirit-vault/visit.server";
import { allowVaultActivity } from "@/lib/spirit-vault/throttle.server";
import { visitAccountsEnabled } from "@/lib/spirit-vault/visit";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "cache-control": "private, no-store" };
  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  if (!visitAccountsEnabled() || !restaurantId) return new Response(null, { status: 404, headers });
  try {
    const { userId } = await auth();
    const visit = await currentVisit(restaurantId, true, userId);
    if (!visit) return new Response(null, { status: 403, headers });
    return Response.json({ expiresAt: visit.expiresAt.toISOString() }, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (!visitAccountsEnabled()) return new Response("Not available", { status: 404 });
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response("Forbidden", { status: 403 });
  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  if (!restaurantId) return new Response("Not available", { status: 503 });
  try {
    if (Number(request.headers.get("content-length")) > 5000) return new Response("Request too large", { status: 413 });
    const body = await request.text(); if (body.length > 5000) return new Response("Request too large", { status: 413 });
    const { userId } = await auth(); const visit = await currentVisit(restaurantId, true, userId);
    if (!visit) return new Response("Your visit has expired", { status: 403 });
    if (!await allowVaultActivity(restaurantId, visit.id))
      return new Response("Too many activity updates", { status: 429, headers: { "cache-control": "private, no-store" } });
    await recordVisitActivity(restaurantId, visit.id, JSON.parse(body));
    return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
  } catch { return new Response("Could not save this activity. Please try again.", { status: 400 }); }
}
