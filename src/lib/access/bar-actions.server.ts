import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { isBartenderOnly } from "./roles";

/** A server action can be posted from another route. Do not trust middleware claims. */
export async function denyBartenderOnlyAction(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new Error("unauthorized");
  const roles = await prisma.userRestaurantRole.findMany({
    where: { clerkUserId: userId }, select: { role: true },
  });
  if (isBartenderOnly(roles.map(row => row.role))) throw new Error("Forbidden");
  return userId;
}
