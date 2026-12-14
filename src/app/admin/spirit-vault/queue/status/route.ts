import { menuStaff } from "@/lib/spirit-vault/printed-menu.server";
import { loadFlightQueue, loadFlightHistory, QueueError } from "@/lib/spirit-vault/flight-queue.server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const tenant = url.searchParams.get("restaurantId");
  if (!tenant) return new Response("Venue required", { status: 400 });
  const staff = await menuStaff(tenant);
  if (!staff) return new Response("Forbidden", { status: 403 });
  try {
    const result = url.searchParams.get("count") === "1"
      ? { pending: await prisma.guestFlightRequest.count({ where: { restaurantId: staff.restaurantId, status: "PENDING" } }) }
      : url.searchParams.get("view") === "history" ? await loadFlightHistory(staff.restaurantId, {
        code: url.searchParams.get("code") || "", date: url.searchParams.get("date") || "", page: url.searchParams.get("page") || "0",
      }) : await loadFlightQueue(staff.restaurantId);
    return Response.json(result, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof QueueError) return new Response(error.message, { status: error.status, headers: { "cache-control": "no-store" } });
    return new Response("Flight queue unavailable", { status: 503, headers: { "cache-control": "no-store" } });
  }
}
