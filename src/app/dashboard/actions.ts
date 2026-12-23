"use server";
import { denyBartenderOnlyAction } from "@/lib/access/bar-actions.server";

import { revalidatePath } from "next/cache";
import { saveDashboardLayoutForUser } from "@/lib/dashboard/layout-store";

// Persist the signed-in user's dashboard layout (module-grid order + pinned
// Quick Access modules). Called from the client on drag-end / pin-toggle; the UI
// already reflects the change optimistically.
export async function saveDashboardLayout(order: string[], pinned: string[]): Promise<void> {
  const userId = await denyBartenderOnlyAction();
  await saveDashboardLayoutForUser(userId, order, pinned);
  // Bust the cached /dashboard render so navigating away and back reflects the
  // new layout (otherwise the Router Cache serves the pre-change page).
  revalidatePath("/dashboard");
}
