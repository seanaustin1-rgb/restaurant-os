import { prisma } from "@/lib/prisma";
import { dailyCardSheet, dailyCardTokenValid } from "@/lib/spirit-vault/daily-cards";
import { vaultTenantId } from "@/lib/spirit-vault/day-code";

// Machine endpoint for the restaurant PC's morning print job. Public to Clerk, gated by
// SPIRIT_VAULT_PRINT_TOKEN. Staff use /admin/spirit-vault/today?layout=sheet instead.
export const dynamic = "force-dynamic";

const headers = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  if (!dailyCardTokenValid(request.headers.get("authorization")))
    return new Response("Not found", { status: 404, headers });
  const restaurantId = vaultTenantId();
  const venue = restaurantId && await prisma.restaurant.findUnique({ where: { id: restaurantId }, select: { name: true } });
  const html = restaurantId && venue ? await dailyCardSheet(restaurantId, venue.name) : null;
  // Never hand the unattended job a sheet without a working code.
  if (!html) return new Response("Daily code unavailable", { status: 503, headers });
  return new Response(html, { headers: { ...headers, "content-type": "text/html; charset=utf-8" } });
}
