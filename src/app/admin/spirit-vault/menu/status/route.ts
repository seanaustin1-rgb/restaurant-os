import { prisma } from "@/lib/prisma";
import { loadPrintedMenu, menuStaff } from "@/lib/spirit-vault/printed-menu.server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const restaurantId = new URL(request.url).searchParams.get("restaurantId");
  if (!restaurantId) return new Response("Venue required", { status: 400 });
  const staff = await menuStaff(restaurantId);
  if (!staff) return new Response("Forbidden", { status: 403 });
  try {
    const menu = await loadPrintedMenu(prisma, staff.restaurantId);
    return Response.json(menu.status, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return new Response("Menu status unavailable", { status: 503, headers: { "cache-control": "no-store" } });
  }
}
