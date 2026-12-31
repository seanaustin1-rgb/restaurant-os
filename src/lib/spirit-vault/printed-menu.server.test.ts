import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({
  auth: vi.fn(), roles: vi.fn(), restaurant: vi.fn(), listings: vi.fn(), flights: vi.fn(), config: vi.fn(), upsert: vi.fn(), transaction: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: h.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  userRestaurantRole: { findFirst: h.roles }, restaurant: { findUniqueOrThrow: h.restaurant },
  venueSpirit: { findMany: h.listings }, spiritFlight: { findMany: h.flights },
  moduleConfig: { findUnique: h.config, upsert: h.upsert }, $transaction: h.transaction,
} }));
import { prisma } from "@/lib/prisma";
import { confirmMenuPrint, loadPrintedMenu, menuStaff, MENU_PRINT_KEY } from "./printed-menu.server";
import { markMenuPrinted } from "@/app/admin/spirit-vault/menu/actions";
import { GET } from "@/app/admin/spirit-vault/menu/status/route";
import { GET as PRINT } from "@/app/admin/spirit-vault/menu/print/route";
import { FLIGHT_PRICING_FORMULA_VERSION } from "./flight-pricing";

const definition = { displayName: "Test rye", brand: "Test", expression: "Rye", category: "Rye" };
const listing = () => ({ id: "bottle", definition, offers: [{ priceUsd: 10, pourSizeOz: 1.5, availability: "In stock" }] });
const flight = () => ({ id: "house", name: "House flight", description: "Try three", suggestedPriceUsd: 17.5,
  pricingFormulaVersion: FLIGHT_PRICING_FORMULA_VERSION,
  items: [1, 2, 3].map(i => ({ venueSpiritId: `b${i}`, pourSizeOz: .75,
    venueSpirit: { recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED", definition },
    spiritPour: { venueSpiritId: `b${i}`, priceUsd: 10, pourSizeOz: 1.5, availability: "In stock" },
  })),
});

beforeEach(() => {
  vi.resetAllMocks();
  h.auth.mockResolvedValue({ userId: "staff" });
  h.roles.mockResolvedValue({ restaurantId: "echo" });
  h.restaurant.mockResolvedValue({ name: "Echo" });
  h.listings.mockResolvedValue([listing()]);
  h.flights.mockResolvedValue([]);
  h.config.mockResolvedValue(null);
  h.transaction.mockImplementation(async callback => callback(prisma));
});

describe("staff menu isolation and source selection", () => {
  it("does not fall back to another venue when the requested venue is forbidden", async () => {
    h.roles.mockResolvedValue(null);
    expect(await menuStaff("other")).toBeNull();
    expect(h.roles).toHaveBeenCalledTimes(1);
    expect(h.roles.mock.calls[0][0].where).toMatchObject({ restaurantId: "other", role: { in: ["OPERATOR", "MANAGER"] } });
  });
  it("rejects anonymous viewers and malformed venue input", async () => {
    h.auth.mockResolvedValue({ userId: null });
    expect(await menuStaff("echo")).toBeNull();
    expect(await menuStaff(42 as unknown as string)).toBeNull();
    expect(h.roles).not.toHaveBeenCalled();
  });
  it("reads only this venue's published listings and flights", async () => {
    await loadPrintedMenu(prisma, "echo");
    expect(h.listings.mock.calls[0][0].where).toEqual({ restaurantId: "echo", recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" });
    expect(h.flights.mock.calls[0][0].where).toEqual({ restaurantId: "echo", status: "PUBLISHED" });
    expect(h.config.mock.calls[0][0].where).toEqual({ restaurantId_moduleKey: { restaurantId: "echo", moduleKey: MENU_PRINT_KEY } });
    expect(h.listings.mock.calls[0][0].select.offers.where).toEqual({ isPrimary: true });
  });
  it("omits unavailable or unpriced bottles and flights with unavailable pours", async () => {
    h.listings.mockResolvedValue([{ ...listing(), offers: [{ priceUsd: 10, pourSizeOz: 1.5, availability: "SOLD_OUT" }] },
      { ...listing(), offers: [{ priceUsd: null, pourSizeOz: 1.5, availability: "In stock" }] }]);
    const f = flight(); f.items[2].spiritPour.availability = "Out of stock";
    h.flights.mockResolvedValue([f]);
    expect((await loadPrintedMenu(prisma, "echo")).snapshot.rows).toEqual([]);
  });
  it("keeps untracked bottles without printing availability placeholders", async () => {
    h.listings.mockResolvedValue([{ ...listing(), offers: [{ priceUsd: 10, pourSizeOz: 1.5, availability: null }] }]);
    expect((await loadPrintedMenu(prisma, "echo")).snapshot.rows[0].availability).toBe("");
  });
  it("checks saved house-flight prices and serving sizes against current offers", async () => {
    h.flights.mockResolvedValue([flight()]);
    expect((await loadPrintedMenu(prisma, "echo")).status.reviewFlights).toEqual([]);
    const f = flight(); f.items[0].spiritPour.priceUsd = 12;
    h.flights.mockResolvedValue([f]);
    expect((await loadPrintedMenu(prisma, "echo")).status.reviewFlights).toEqual(["house"]);
    f.items[0].spiritPour.priceUsd = 10; f.items[0].pourSizeOz = 1;
    expect((await loadPrintedMenu(prisma, "echo")).status.reviewFlights).toEqual(["house"]);
  });
});

describe("shared print confirmation", () => {
  it("only records the current rendered version and identifies the authenticated staffer", async () => {
    const menu = await loadPrintedMenu(prisma, "echo");
    expect(await markMenuPrinted("echo", menu.signature)).toHaveProperty("printedAt");
    expect(h.transaction.mock.calls[0][1]).toEqual({ isolationLevel: "Serializable" });
    const saved = h.upsert.mock.calls[0][0];
    expect(saved.create).toMatchObject({ restaurantId: "echo", moduleKey: MENU_PRINT_KEY, isEnabled: false });
    expect(saved.update.settings.printed).toMatchObject({ snapshot: menu.snapshot, printedBy: "staff" });
    h.config.mockResolvedValue({ settings: saved.update.settings });
    expect((await loadPrintedMenu(prisma, "echo")).status.needsPrint).toBe(false);
    const changed = listing(); changed.offers[0].priceUsd = 12;
    h.listings.mockResolvedValue([changed]);
    expect((await loadPrintedMenu(prisma, "echo")).status).toMatchObject({ needsPrint: true, prices: 1 });
  });
  it("rejects an old print preview when a price changed after it was opened", async () => {
    const menu = await loadPrintedMenu(prisma, "echo");
    const changed = listing(); changed.offers[0].priceUsd = 12;
    h.listings.mockResolvedValue([changed]);
    await expect(confirmMenuPrint("echo", menu.signature, "staff")).rejects.toThrow("The menu changed");
    expect(h.upsert).not.toHaveBeenCalled();
  });
  it("does not clear the flag for stale house flights or an empty menu", async () => {
    const f = flight(); f.suggestedPriceUsd = 15;
    h.flights.mockResolvedValue([f]);
    let menu = await loadPrintedMenu(prisma, "echo");
    await expect(confirmMenuPrint("echo", menu.signature, "staff")).rejects.toThrow("Review and re-save");
    h.flights.mockResolvedValue([]); h.listings.mockResolvedValue([]);
    menu = await loadPrintedMenu(prisma, "echo");
    await expect(confirmMenuPrint("echo", menu.signature, "staff")).rejects.toThrow("no available");
    expect(h.upsert).not.toHaveBeenCalled();
  });
  it("cannot acknowledge another venue or disclose DB errors", async () => {
    h.roles.mockResolvedValue(null);
    expect(await markMenuPrinted("other", "a".repeat(64))).toHaveProperty("error", "You need staff access at this venue.");
    expect(h.transaction).not.toHaveBeenCalled();
    h.roles.mockResolvedValue({ restaurantId: "echo" });
    h.transaction.mockRejectedValue(new Error("private database connection string"));
    expect(await markMenuPrinted("echo", "a".repeat(64))).toEqual({ error: "Could not confirm the print. Reload and try again." });
  });
  it("requires staff access and returns noncached polling status without print records", async () => {
    h.roles.mockResolvedValue(null);
    const url = "https://example.test/admin/spirit-vault/menu/status?restaurantId=other";
    expect((await GET(new Request(url))).status).toBe(403);
    expect(h.listings).not.toHaveBeenCalled();
    h.roles.mockResolvedValue({ restaurantId: "echo" });
    const response = await GET(new Request(url.replace("other", "echo")));
    expect(response.headers.get("cache-control")).toContain("no-store");
    const data = await response.json();
    expect(data).toMatchObject({ needsPrint: true, printedAt: null });
    expect(data).not.toHaveProperty("snapshot");
    expect(h.upsert).not.toHaveBeenCalled();
  });
  it("prints only the version on the menu page, for this venue's staff", async () => {
    const url = (version: string) => new Request(`https://example.test/admin/spirit-vault/menu/print?restaurantId=echo&version=${version}`);
    const menu = await loadPrintedMenu(prisma, "echo");
    const ok = await PRINT(url(menu.signature));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toContain("no-store");
    expect(await ok.text()).toContain("size:8.5in 14in");
    expect((await PRINT(url("stale"))).status).toBe(409);
    const f = flight(); f.suggestedPriceUsd = 15; h.flights.mockResolvedValue([f]);
    expect((await PRINT(url((await loadPrintedMenu(prisma, "echo")).signature))).status).toBe(409);
    h.roles.mockResolvedValue(null);
    expect((await PRINT(url(menu.signature))).status).toBe(403);
  });
  it("adds dessert whiskeys for Echo's venue only, and never to an empty menu", async () => {
    vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo");
    try {
      const dessert = async (id: string) => (await loadPrintedMenu(prisma, id)).snapshot.rows.filter(r => r.category === "Dessert Whiskey").length;
      expect(await dessert("echo")).toBe(12);
      expect(await dessert("other")).toBe(0);
      h.listings.mockResolvedValue([]);
      expect(await dessert("echo")).toBe(0);
    } finally { vi.unstubAllEnvs(); }
  });
});
