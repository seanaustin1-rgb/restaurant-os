import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(), findFirst: vi.fn(), count: vi.fn(), upsert: vi.fn(), updateUserMetadata: vi.fn(), revalidatePath: vi.fn(),
  findInvite: vi.fn(), updateInvite: vi.fn(), getUser: vi.fn(), transaction: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: h.auth,
  clerkClient: async () => ({ users: { getUser: h.getUser, updateUserMetadata: h.updateUserMetadata } }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  userRestaurantRole: { findFirst: h.findFirst, count: h.count, upsert: h.upsert },
  businessAccessInvite: { findUnique: h.findInvite, update: h.updateInvite },
  $transaction: h.transaction,
} }));
vi.mock("next/cache", () => ({ revalidatePath: h.revalidatePath }));
vi.mock("@/lib/email/access-invite", () => ({ sendAccessInviteEmail: vi.fn() }));

import { acceptAccessInvite, saveAccessRole } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  h.auth.mockResolvedValue({ userId: "owner" });
  h.count.mockImplementation(async (args) => args.where.role ? 0 : 1);
  h.findFirst.mockResolvedValue({ restaurantId: "tenant_a" });
  h.upsert.mockResolvedValue({ id: "role_1" });
  h.findInvite.mockResolvedValue({
    id: "invite_1", restaurantId: "tenant_a", email: "staff@example.com", role: "MANAGER", status: "PENDING",
  });
  h.getUser.mockResolvedValue({
    primaryEmailAddressId: "email_1",
    emailAddresses: [{ id: "email_1", emailAddress: "staff@example.com", verification: { status: "verified" } }],
  });
  h.updateInvite.mockResolvedValue({ id: "invite_1" });
  h.transaction.mockResolvedValue([]);
});

describe("business access grants", () => {
  it("clears the grantee's Team-only metadata after saving a business role", async () => {
    await saveAccessRole({ clerkUserId: "staff", role: "MANAGER" });
    expect(h.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: { clerkUserId: "staff", restaurantId: "tenant_a", role: "MANAGER" },
    }));
    expect(h.updateUserMetadata).toHaveBeenCalledWith("staff", { publicMetadata: { teamOnly: false, barOnly: false } });
    expect(h.upsert.mock.invocationCallOrder[0]).toBeLessThan(h.updateUserMetadata.mock.invocationCallOrder[0]);
  });

  it("rejects an invite addressed to a different email without granting access", async () => {
    h.auth.mockResolvedValue({ userId: "staff" });
    h.getUser.mockResolvedValue({
      primaryEmailAddressId: "email_1",
      emailAddresses: [{ id: "email_1", emailAddress: "other@example.com" }],
    });
    await expect(acceptAccessInvite("token_1")).rejects.toThrow("This invite is for staff@example.com");
    expect(h.upsert).not.toHaveBeenCalled();
    expect(h.transaction).not.toHaveBeenCalled();
    expect(h.updateUserMetadata).not.toHaveBeenCalled();
  });

  it("accepts a matching email invite and clears Team-only after the role is granted", async () => {
    h.auth.mockResolvedValue({ userId: "staff" });
    await expect(acceptAccessInvite("token_1")).resolves.toBe("/onboarding");
    expect(h.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: { clerkUserId: "staff", restaurantId: "tenant_a", role: "MANAGER" },
    }));
    expect(h.transaction).toHaveBeenCalledOnce();
    expect(h.updateUserMetadata).toHaveBeenCalledWith("staff", { publicMetadata: { teamOnly: false, barOnly: false } });
    expect(h.transaction.mock.invocationCallOrder[0]).toBeLessThan(h.updateUserMetadata.mock.invocationCallOrder[0]);
  });
});

it("lands a verified bartender invite on the queue", async () => {
  h.auth.mockResolvedValue({ userId: "staff" });
  h.findInvite.mockResolvedValue({ id: "invite_1", restaurantId: "tenant_a", email: "staff@example.com", role: "BARTENDER", status: "PENDING" });
  h.getUser.mockResolvedValue({ primaryEmailAddressId: "email_1", emailAddresses: [
    { id: "email_1", emailAddress: "staff@example.com", verification: { status: "verified" } },
  ] });
  h.count.mockResolvedValue(1);
  h.findFirst.mockResolvedValueOnce(null);
  await expect(acceptAccessInvite("token_1")).resolves.toBe("/admin/spirit-vault/queue");
  expect(h.updateUserMetadata).toHaveBeenCalledWith("staff", { publicMetadata: { teamOnly: false, barOnly: true } });
});

it.each(["OPERATOR", "CONSULTANT", "MANAGER", "INVESTOR", "BARTENDER"])("refuses an unverified primary email for %s", async role => {
  h.auth.mockResolvedValue({ userId: "staff" });
  h.findFirst.mockResolvedValueOnce(null);
  h.findInvite.mockResolvedValue({ id: "invite_1", restaurantId: "tenant_a", email: "staff@example.com", role, status: "PENDING" });
  h.getUser.mockResolvedValue({ primaryEmailAddressId: "email_1", emailAddresses: [
    { id: "email_1", emailAddress: "staff@example.com", verification: { status: "unverified" } },
  ] });
  await expect(acceptAccessInvite("token_1")).rejects.toThrow("This invite is for");
  expect(h.transaction).not.toHaveBeenCalled();
});
