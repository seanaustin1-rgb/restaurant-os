import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ locked: vi.fn(), wrong: vi.fn(), redeem: vi.fn(), profile: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: "guest" }), currentUser: async () => null }));
vi.mock("next/headers", () => ({ headers: () => new Headers() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/spirit-vault/throttle.server", () => ({ vaultCodeLocked: h.locked, recordWrongVaultCode: h.wrong }));
vi.mock("@/lib/spirit-vault/membership", () => ({
  createPrismaMembershipStore: () => ({}), redeemMembershipCode: h.redeem, upsertGuestProfile: h.profile,
}));
beforeEach(() => {
  vi.resetModules(); vi.resetAllMocks();
  vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo");
  vi.stubEnv("SPIRIT_VAULT_RATE_SECRET", "fixture");
  vi.stubEnv("VERCEL", "");
  h.locked.mockResolvedValue(false);
  h.profile.mockResolvedValue("guest");
});
afterEach(() => vi.unstubAllEnvs());
it("rejects locked membership redemption before changing the profile or redeeming", async () => {
  const { redeemMembershipCodeAction } = await import("./actions");
  h.locked.mockResolvedValueOnce(true);
  expect(await redeemMembershipCodeAction("valid-input")).toEqual({ ok: false, reason: "not_found" });
  expect(h.profile).not.toHaveBeenCalled();
  expect(h.redeem).not.toHaveBeenCalled();
});
it("counts unknown credentials but not valid or expired credentials", async () => {
  const { redeemMembershipCodeAction } = await import("./actions");
  h.redeem.mockResolvedValueOnce({ ok: false, reason: "not_found" })
    .mockResolvedValueOnce({ ok: false, reason: "expired" })
    .mockResolvedValueOnce({ ok: true, currentPeriodEnd: new Date(0), extended: false });
  await redeemMembershipCodeAction("wrong");
  await redeemMembershipCodeAction("expired");
  expect((await redeemMembershipCodeAction("correct")).ok).toBe(true);
  expect(h.wrong).toHaveBeenCalledExactlyOnceWith("echo", "membership-code", expect.any(String));
});
