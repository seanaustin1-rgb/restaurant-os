import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { SPIRIT_VAULT_STAFF_ROLES } from "@/lib/access/roles";
export async function menuStaff(restaurantId?: string) {
  if (restaurantId !== undefined && (typeof restaurantId !== "string" || !restaurantId.trim() || restaurantId.length > 128)) return null;
  const { userId } = await auth();
  if (!userId) return null;
  const where = { clerkUserId: userId, role: { in: [...SPIRIT_VAULT_STAFF_ROLES] }, restaurant: { businessType: "RESTAURANT" as const } };
  const preferred = restaurantId || process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  const select = { restaurantId: true };
  const role = (preferred ? await prisma.userRestaurantRole.findFirst({ where: { ...where, restaurantId: preferred }, select }) : null)
    ?? (!restaurantId ? await prisma.userRestaurantRole.findFirst({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select }) : null);
  return role ? { userId, restaurantId: role.restaurantId } : null;
}
