import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ visit: vi.fn(), membership: vi.fn(), dayGate: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => ({ value: "TODAY" }) }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("./visit.server", () => ({ currentVisit: h.visit }));
vi.mock("./day-code", () => ({ dayGateEnabled: h.dayGate, isValidDayCode: () => true }));
vi.mock("./membership", () => ({ hasActiveMembership: h.membership }));
import { resolveVaultAccess } from "./vault-access";
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "true"); h.dayGate.mockReturnValue(true); h.visit.mockResolvedValue(null); h.membership.mockResolvedValue(false); });
it("does not let a raw daily code or legacy cookie bypass the four-hour visit entitlement", async () => {
  expect(await resolveVaultAccess({ restaurantId: "echo", providedCode: "TODAY" })).toEqual({ allowed: false, via: null });
});
it("grants a valid visit and preserves separately purchased membership entitlements", async () => {
  h.visit.mockResolvedValueOnce({ id: "visit" }); expect(await resolveVaultAccess({ restaurantId: "echo" })).toEqual({ allowed: true, via: "visit" });
  h.membership.mockResolvedValue(true); expect(await resolveVaultAccess({ restaurantId: "echo", clerkUserId: "member" })).toEqual({ allowed: true, via: "member-offpremise" });
});

it("requires a tenant membership when both on-site mechanisms are disabled", async () => {
  vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "false");
  h.dayGate.mockReturnValue(false);
  const opts = { restaurantId: "echo", providedCode: "TODAY" };
  expect(await resolveVaultAccess(opts)).toEqual({ allowed: false, via: null });
  expect(h.visit).not.toHaveBeenCalled();
  h.membership.mockResolvedValueOnce(true);
  expect(await resolveVaultAccess({ ...opts, clerkUserId: "member" }))
    .toEqual({ allowed: true, via: "member-offpremise" });
  expect(h.membership).toHaveBeenCalledWith(expect.anything(), "member", "echo");
});
