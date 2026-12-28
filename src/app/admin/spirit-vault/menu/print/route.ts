import { prisma } from "@/lib/prisma";
import { loadPrintedMenu, menuStaff } from "@/lib/spirit-vault/printed-menu.server";
import { menuSheetHtml } from "@/lib/spirit-vault/menu-sheet";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const restaurantId = params.get("restaurantId");
  if (!restaurantId) return new Response("Venue required", { status: 400 });
  const staff = await menuStaff(restaurantId);
  if (!staff) return new Response("Forbidden", { status: 403 });
  const headers = { "cache-control": "private, no-store" };
  const menu = await loadPrintedMenu(prisma, staff.restaurantId).catch(() => null);
  if (!menu) return new Response("Menu unavailable. Refresh and try again.", { status: 503, headers });
  // Print exactly the version staff will confirm on the menu page.
  if (params.get("version") !== menu.signature) return new Response("The menu changed. Go back, reload the menu page and open it again.", { status: 409, headers });
  if (menu.status.reviewFlights.length) return new Response("Review and re-save the flagged house flights before printing.", { status: 409, headers });
  if (!menu.snapshot.rows.length) return new Response("There are no available, priced items to print.", { status: 409, headers });
  return new Response(menuSheetHtml({ venue: menu.snapshot.venue, version: menu.signature, rows: menu.snapshot.rows, styles: menu.styles }),
    { headers: { ...headers, "content-type": "text/html; charset=utf-8" } });
}
