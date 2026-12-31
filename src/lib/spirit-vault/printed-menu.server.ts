import { auth } from "@clerk/nextjs/server";
import { Prisma, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SPIRIT_VAULT_BAR_ROLES, SPIRIT_VAULT_STAFF_ROLES } from "@/lib/access/roles";
import { flightAvailable, itemEligibility, usablePour } from "./availability";
import { calculateFlightPricing, flightSize, FLIGHT_PRICING_FORMULA_VERSION, ozLabel } from "./flight-pricing";
import { menuSignature, menuPrintStatus, readMenuPrintRecord, type MenuRow, type MenuSnapshot } from "./printed-menu";
import { DESSERT_ROWS } from "./menu-sheet";

export const MENU_PRINT_KEY = "spiritVaultPrintedMenu";
type Db = Pick<Prisma.TransactionClient, "restaurant" | "venueSpirit" | "spiritFlight" | "moduleConfig">;

async function staffForRoles(roles: readonly UserRole[], restaurantId?: string) {
  if (restaurantId !== undefined && (typeof restaurantId !== "string" || !restaurantId.trim() || restaurantId.length > 128)) return null;
  const { userId } = await auth();
  if (!userId) return null;
  const where = { clerkUserId: userId, role: { in: [...roles] }, restaurant: { businessType: "RESTAURANT" as const } };
  const preferred = restaurantId || process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  const select = { restaurantId: true };
  const role = (preferred ? await prisma.userRestaurantRole.findFirst({ where: { ...where, restaurantId: preferred }, select }) : null)
    ?? (!restaurantId ? await prisma.userRestaurantRole.findFirst({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select }) : null);
  return role ? { userId, restaurantId: role.restaurantId } : null;
}

export const menuStaff = (restaurantId?: string) => staffForRoles(SPIRIT_VAULT_STAFF_ROLES, restaurantId);
export const barStaff = (restaurantId?: string) => staffForRoles(SPIRIT_VAULT_BAR_ROLES, restaurantId);

export async function loadPrintedMenu(db: Db, restaurantId: string) {
  const [restaurant, listings, flights, config] = await Promise.all([
    db.restaurant.findUniqueOrThrow({ where: { id: restaurantId }, select: { name: true } }),
    db.venueSpirit.findMany({
      where: { restaurantId, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" },
      select: {
        id: true, definition: { select: { displayName: true, brand: true, expression: true, category: true, subcategory: true, style: true } },
        offers: { where: { isPrimary: true }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
          select: { priceUsd: true, pourSizeOz: true, availability: true } },
      },
    }),
    db.spiritFlight.findMany({
      where: { restaurantId, status: "PUBLISHED" },
      select: {
        id: true, name: true, description: true, suggestedPriceUsd: true, pricingFormulaVersion: true,
        items: { orderBy: { sortOrder: "asc" }, select: {
          ...itemEligibility, pourSizeOz: true,
          venueSpirit: { select: { ...itemEligibility.venueSpirit.select,
            definition: { select: { displayName: true, brand: true, expression: true } } } },
        } },
      },
    }),
    db.moduleConfig.findUnique({ where: { restaurantId_moduleKey: { restaurantId, moduleKey: MENU_PRINT_KEY } }, select: { settings: true } }),
  ]);
  const name = (d: { displayName: string | null; brand: string; expression: string | null }) =>
    d.displayName?.trim() || [d.brand, d.expression].filter(Boolean).join(" ");
  const rows: MenuRow[] = listings.flatMap(listing => {
    const offer = listing.offers.find(usablePour);
    if (!offer) return [];
    const availability = offer.availability?.trim();
    return [{ id: `spirit:${listing.id}`, kind: "spirit", name: name(listing.definition), category: listing.definition.category,
      description: "", price: Number(offer.priceUsd), serving: ozLabel(Number(offer.pourSizeOz)),
      // The footer covers untracked stock once; never repeat a placeholder per bottle.
      availability: availability && !/pending/i.test(availability) ? availability : "",
      pours: [] }];
  });
  const reviewFlights: string[] = [];
  for (const flight of flights) {
    if (!flightAvailable(flight.items)) continue;
    const price = Number(flight.suggestedPriceUsd);
    const current = calculateFlightPricing(flight.items.map((item, i) => ({
      id: String(i), venueSpiritId: item.venueSpiritId,
      priceUsd: Number(item.spiritPour!.priceUsd), pourSizeOz: Number(item.spiritPour!.pourSizeOz),
    })));
    if (flight.suggestedPriceUsd == null || price !== current.totalPriceUsd
      || flight.pricingFormulaVersion !== FLIGHT_PRICING_FORMULA_VERSION
      || flight.items.some(item => Number(item.pourSizeOz) !== flightSize(flight.items.length))) reviewFlights.push(flight.id);
    rows.push({ id: `flight:${flight.id}`, kind: "flight", name: flight.name, category: "Tasting flights",
      description: flight.description?.trim() ?? "", price, serving: `${flight.items.length} × ${ozLabel(Number(flight.items[0].pourSizeOz))}`,
      availability: "", pours: flight.items.map(item => name(item.venueSpirit.definition)) });
  }
  // Echo's flavored whiskeys are not Vault records; add them for that venue's menu only.
  if (rows.length && restaurantId === process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim()) rows.push(...DESSERT_ROWS);
  rows.sort((a, b) => a.category.localeCompare(b.category, "en") || a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id, "en"));
  const snapshot: MenuSnapshot = { version: 1, venue: restaurant.name, rows };
  const signature = menuSignature(snapshot);
  const status = { ...menuPrintStatus(snapshot, readMenuPrintRecord(config?.settings)), reviewFlights, revision: signature };
  // Layout only (which tequila heading, for example), so not part of the signature.
  const styles = new Map(listings.map(l => [`spirit:${l.id}`, [l.definition.subcategory, l.definition.style].filter(Boolean).join(" ")]));
  return { snapshot, signature, status, styles };
}

export async function confirmMenuPrint(restaurantId: string, signature: string, userId: string) {
  return prisma.$transaction(async tx => {
    const menu = await loadPrintedMenu(tx, restaurantId);
    if (menu.signature !== signature) throw new Error("The menu changed. Reload and print the updated version before confirming.");
    if (menu.status.reviewFlights.length) throw new Error("Review and re-save the flagged house flights before printing.");
    if (!menu.snapshot.rows.length) throw new Error("There are no available, priced items to print.");
    const printedAt = new Date().toISOString();
    const settings = { printed: { snapshot: menu.snapshot, printedAt, printedBy: userId } } as unknown as Prisma.InputJsonValue;
    await tx.moduleConfig.upsert({
      where: { restaurantId_moduleKey: { restaurantId, moduleKey: MENU_PRINT_KEY } },
      create: { restaurantId, moduleKey: MENU_PRINT_KEY, isEnabled: false, settings },
      update: { settings },
    });
    return printedAt;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
