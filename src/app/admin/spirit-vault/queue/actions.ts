"use server";
import { revalidatePath } from "next/cache";
import { barStaff } from "@/lib/spirit-vault/printed-menu.server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { assertQueueReady, QueueError, readQueueSnapshot } from "@/lib/spirit-vault/flight-queue.server";

export async function closeFlightRequest(restaurantId: string, id: string, status: "PRINTED" | "CANCELLED") {
  const staff = await barStaff(restaurantId);
  if (!staff || typeof id !== "string" || id.length > 64 || !["PRINTED", "CANCELLED"].includes(status))
    return { error: "Staff access at this venue is required." };
  try {
    const result = await prisma.$transaction(async tx => {
      if (status === "PRINTED") {
        const row = await tx.guestFlightRequest.findFirst({ where: { id, restaurantId: staff.restaurantId, status: "PENDING" }, select: { snapshot: true } });
        if (!row) return { count: 0 };
        await assertQueueReady(staff.restaurantId, readQueueSnapshot(row.snapshot), tx);
      }
      return tx.guestFlightRequest.updateMany({
        where: { id, restaurantId: staff.restaurantId, status: "PENDING" },
        data: { status, handledBy: staff.userId, printedAt: status === "PRINTED" ? new Date() : null },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!result.count) return { error: "This flight has already been handled. Refresh the queue." };
    revalidatePath("/admin/spirit-vault/queue");
    return {};
  } catch (error) { return { error: error instanceof QueueError ? error.message : "Could not update this flight. Please refresh and try again." }; }
}
