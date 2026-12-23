import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ auth: vi.fn(), roles: vi.fn(), save: vi.fn(), member: vi.fn(), notes: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: h.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  userRestaurantRole: { findMany: h.roles, findUnique: h.member },
  metricNote: { findMany: h.notes },
} }));
vi.mock("@/lib/dashboard/layout-store", () => ({ saveDashboardLayoutForUser: h.save }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { denyBartenderOnlyAction } from "./bar-actions.server";
import { saveDashboardLayout } from "@/app/dashboard/actions";
import { listMetricNotes } from "@/app/dashboard/metric-notes/actions";

beforeEach(() => vi.resetAllMocks());
it.each([undefined, {}, { barOnly: false }])("denies a bartender without trusting claims (%j)", async metadata => {
  h.auth.mockResolvedValue({ userId: "staff", sessionClaims: { metadata } });
  h.roles.mockResolvedValue([{ role: "BARTENDER" }]);
  await expect(denyBartenderOnlyAction()).rejects.toThrow("Forbidden");
  await expect(saveDashboardLayout([], [])).rejects.toThrow("Forbidden");
  expect(h.save).not.toHaveBeenCalled();
});
it("denies venue business reads when the user is a bartender there, even with a role elsewhere", async () => {
  h.auth.mockResolvedValue({ userId: "staff", sessionClaims: {} });
  h.member.mockResolvedValue({ role: "BARTENDER" });
  await expect(listMetricNotes("bar-venue")).resolves.toEqual([]);
  expect(h.member).toHaveBeenCalledWith(expect.objectContaining({
    where: { clerkUserId_restaurantId: { clerkUserId: "staff", restaurantId: "bar-venue" } },
  }));
  expect(h.notes).not.toHaveBeenCalled();
});
