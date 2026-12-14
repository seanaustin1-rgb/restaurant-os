"use server";

import { revalidatePath } from "next/cache";
import { confirmMenuPrint, menuStaff } from "@/lib/spirit-vault/printed-menu.server";

export async function markMenuPrinted(restaurantId: string, signature: string): Promise<{ error?: string; printedAt?: string }> {
  const staff = await menuStaff(restaurantId);
  if (!staff) return { error: "You need staff access at this venue." };
  if (!/^[a-f0-9]{64}$/.test(signature)) return { error: "Reload the menu before confirming." };
  try {
    const printedAt = await confirmMenuPrint(staff.restaurantId, signature, staff.userId);
    revalidatePath("/admin/spirit-vault");
    revalidatePath("/admin/spirit-vault/flights");
    revalidatePath("/admin/spirit-vault/menu");
    return { printedAt };
  } catch (error) {
    // Only known validation messages may leave the server; never expose DB errors.
    const message = error instanceof Error ? error.message : "";
    const known = ["The menu changed.", "Review and re-save", "There are no available"];
    return { error: known.some(prefix => message.startsWith(prefix)) ? message : "Could not confirm the print. Reload and try again." };
  }
}
