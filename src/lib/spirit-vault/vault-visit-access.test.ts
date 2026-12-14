import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ visit: vi.fn(), membership: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => ({ value: "TODAY" }) }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("./visit.server", () => ({ currentVisit: h.visit }));
vi.mock("./day-code", () => ({ dayGateEnabled: () => true, isValidDayCode: () => true }));
vi.mock("./membership", () => ({ hasActiveMembership: h.membership }));
import { resolveVaultAccess } from "./vault-access";
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "true"); h.visit.mockResolvedValue(null); h.membership.mockResolvedValue(false); });
it("does not let a raw daily code or legacy cookie bypass the four-hour visit entitlement", async () => {
  expect(await resolveVaultAccess({ restaurantId: "echo", providedCode: "TODAY" })).toEqual({ allowed: false, via: null });
});
it("grants a valid visit and preserves separately purchased membership entitlements", async () => {
  h.visit.mockResolvedValueOnce({ id: "visit" }); expect(await resolveVaultAccess({ restaurantId: "echo" })).toEqual({ allowed: true, via: "visit" });
  h.membership.mockResolvedValue(true); expect(await resolveVaultAccess({ restaurantId: "echo", clerkUserId: "member" })).toEqual({ allowed: true, via: "member-offpremise" });
});
