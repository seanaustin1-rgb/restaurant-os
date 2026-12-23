import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ settings: vi.fn(), cookie: vi.fn(), find: vi.fn(), create: vi.fn(), profile: vi.fn(), visit: vi.fn(), bottles: vi.fn(), update: vi.fn(), transaction: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: h.cookie }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { moduleConfig: { findUnique: h.settings }, vaultVisit: { findUnique: h.find, create: h.create }, guestProfile: { findFirst: h.profile }, $transaction: h.transaction } }));
import { currentVisit, startVisit, recordVisitActivity } from "./visit.server";
import { visitHash } from "./visit";
const entry = { address: "192.0.2.20", ipHash: "opaque-network" };
const token = "a".repeat(64); const now = new Date("2026-12-14T16:00:00Z");
const visit = { id: "visit", restaurantId: "echo", tokenHash: visitHash(token), guestId: null, revokedAt: null,
  dayKey: "2026-12-14", startedAt: now, expiresAt: new Date("2026-12-14T20:00:00Z"), activity: {} };
beforeEach(() => {
  vi.resetAllMocks(); vi.useFakeTimers(); vi.setSystemTime(now); vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "true");
  h.cookie.mockReturnValue({ value: token }); h.find.mockResolvedValue(visit); h.create.mockImplementation(async ({ data }) => ({ id: "new", ...data }));
  h.visit.mockResolvedValue(visit); h.bottles.mockResolvedValue([{ slug: "rye", definition: { displayName: "Verified Rye", brand: "Rye", expression: null } }]);
  h.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ vaultVisit: { findFirst: h.visit, update: h.update }, venueSpirit: { findMany: h.bottles } }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
it("stores a hash and exactly four hours of access, without exposing the token in database data", async () => {
  h.find.mockResolvedValue(null); const result = await startVisit("echo", undefined, now, undefined, entry);
  expect(result!.visit.expiresAt).toEqual(new Date("2026-12-14T20:00:00Z"));
  const data = h.create.mock.calls[0][0].data;
  expect(data.tokenHash).toBe(visitHash(result!.token)); expect(JSON.stringify(data)).not.toContain(result!.token);
});
it("does not restart an active visit or renew an expired visit using the same day's scan", async () => {
  expect((await startVisit("echo", token, now, undefined, entry))!.visit.expiresAt).toEqual(visit.expiresAt); expect(h.create).not.toHaveBeenCalled();
  expect(await startVisit("echo", token, new Date("2026-12-14T21:00:00Z"), undefined, entry)).toBeNull();
  expect(h.create).not.toHaveBeenCalled();
  expect(await startVisit("echo", token, new Date("2026-12-15T16:00:00Z"), undefined, entry)).not.toBeNull();
});
it("requires the right browser proof, venue, expiry and account owner", async () => {
  expect(await currentVisit("echo")).toEqual(visit);
  expect(h.find.mock.calls[0][0].where).toEqual({ restaurantId_tokenHash: { restaurantId: "echo", tokenHash: visitHash(token) } });
  h.find.mockResolvedValue({ ...visit, guestId: "owner" }); h.profile.mockResolvedValue(null);
  expect(await currentVisit("echo", false, "different-user")).toBeNull();
  expect(h.profile.mock.calls[0][0].where).toEqual({ id: "owner", clerkUserId: "different-user" });
  h.find.mockResolvedValue({ ...visit, expiresAt: now }); expect(await currentVisit("echo")).toBeNull();
  expect(await currentVisit("echo", false)).not.toBeNull();
  h.cookie.mockReturnValue({ value: "public-flight-code" }); h.find.mockClear(); expect(await currentVisit("echo")).toBeNull(); expect(h.find).not.toHaveBeenCalled();
});
it("records only venue-verified bottle metadata and validates draft sizes", async () => {
  await recordVisitActivity("echo", "visit", { kind: "view", slug: "rye", name: "FAKE", guestId: "other" });
  expect(h.visit.mock.calls[0][0].where).toMatchObject({ id: "visit", restaurantId: "echo", revokedAt: null });
  expect(h.update.mock.calls[0][0].data.activity.views).toEqual([{ slug: "rye", name: "Verified Rye" }]);
  await expect(recordVisitActivity("echo", "visit", { kind: "draft", slugs: ["a", "b", "c"], count: 2 })).rejects.toThrow();
  h.visit.mockResolvedValue(null); await expect(recordVisitActivity("other", "visit", { kind: "view", slug: "rye" })).rejects.toThrow("Visit expired");
});

it("persists unique account and outside-network reservations per venue day", async () => {
  const seen = new Set<string>();
  h.create.mockImplementation(async ({ data }) => {
    const keys = [data.accountDayKey && "account:" + data.accountDayKey, data.outsideIpHash && "ip:" + data.outsideIpHash]
      .filter(Boolean).map(key => data.restaurantId + ":" + data.dayKey + ":" + key);
    if (keys.some(key => seen.has(key))) throw new Prisma.PrismaClientKnownRequestError("duplicate", { code: "P2002", clientVersion: "test" });
    keys.forEach(key => seen.add(key));
    return data;
  });
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "guest" })).not.toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "other" })).toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "guest", ipHash: "new-network" })).toBeNull();
  expect(await startVisit("echo", undefined, new Date("2026-12-15T16:00Z"), undefined, { ...entry, userId: "guest" })).not.toBeNull();
  h.settings.mockResolvedValue({ settings: { spiritVaultGuestNetworks: ["192.0.2.0/24"] } });
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "wifi-one" })).not.toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "wifi-two" })).not.toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, deviceDay: "2026-12-14" })).toBeNull();
});
