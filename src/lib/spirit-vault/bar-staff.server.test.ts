import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ auth: vi.fn(), role: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: h.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { userRestaurantRole: { findFirst: h.role } } }));
import { barStaff, menuStaff } from "./printed-menu.server";

beforeEach(() => {
  h.auth.mockResolvedValue({ userId: "staff" });
  h.role.mockImplementation(async ({ where }) => where.restaurantId === "assigned" && where.role.in.includes("BARTENDER")
    ? { restaurantId: "assigned" } : null);
});
afterEach(() => vi.resetAllMocks());

it("allows a bartender only at their venue and excludes the role from menu administration", async () => {
  expect(await barStaff("assigned")).toEqual({ userId: "staff", restaurantId: "assigned" });
  expect(await barStaff("another")).toBeNull();
  expect(await menuStaff("assigned")).toBeNull();
});
