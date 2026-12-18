import { prisma } from "@/lib/prisma";
import { loadPrintedMenu } from "@/lib/spirit-vault/printed-menu.server";
import { MenuPrintStatusBanner } from "./MenuPrintStatusBanner";

export async function MenuPrintNotice({ restaurantId }: { restaurantId: string }) {
  try {
    const menu = await loadPrintedMenu(prisma, restaurantId);
    return <MenuPrintStatusBanner restaurantId={restaurantId} initial={menu.status} />;
  } catch {
    return <MenuPrintStatusBanner restaurantId={restaurantId} initial={null} />;
  }
}
