import { menuStaff } from "@/lib/spirit-vault/printed-menu.server";
import { prisma } from "@/lib/prisma";
import { assertQueueReady, QueueError, readQueueSnapshot } from "@/lib/spirit-vault/flight-queue.server";
import { echoMat } from "@/lib/spirit-vault/echo-mat";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const tenant = url.searchParams.get("restaurantId");
  const id = url.searchParams.get("id");
  if (!tenant || !id) return new Response("Flight and venue required", { status: 400 });
  const staff = await menuStaff(tenant);
  if (!staff) return new Response("Forbidden", { status: 403 });
  const row = await prisma.guestFlightRequest.findFirst({ where: { id, restaurantId: staff.restaurantId, status: { not: "CANCELLED" } }, select: { snapshot: true, status: true } });
  if (!row) return new Response("Flight not found", { status: 404 });
  const snapshot = readQueueSnapshot(row.snapshot);
  try { if (row.status !== "PRINTED") await assertQueueReady(staff.restaurantId, snapshot); }
  catch (error) {
    if (error instanceof QueueError) return new Response(error.message, { status: error.status, headers: { "cache-control": "private, no-store" } });
    return new Response("Could not verify this flight. Refresh and try again.", { status: 503 });
  }
  return new Response(echoMat({ ...snapshot, notice: row.status === "PRINTED" ? "Reprint of a completed flight. This is a historical copy, not a new order." : undefined }), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
