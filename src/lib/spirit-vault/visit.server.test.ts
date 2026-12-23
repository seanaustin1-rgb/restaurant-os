import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ count: vi.fn(), settings: vi.fn(), cookie: vi.fn(), find: vi.fn(), create: vi.fn(), profile: vi.fn(), visit: vi.fn(), bottles: vi.fn(), update: vi.fn(), transaction: vi.fn() }));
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
  h.count.mockResolvedValue(0); h.visit.mockResolvedValue(visit); h.bottles.mockResolvedValue([{ slug: "rye", definition: { displayName: "Verified Rye", brand: "Rye", expression: null } }]);
  h.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ vaultVisit: { findFirst: h.visit, update: h.update, count: h.count, create: h.create }, venueSpirit: { findMany: h.bottles } }));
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

it("preserves the account and device limits per venue day", async () => {
  const seen = new Set<string>();
  h.create.mockImplementation(async ({ data }) => {
    const keys = [data.accountDayKey && "account:" + data.accountDayKey]
      .filter(Boolean).map(key => data.restaurantId + ":" + data.dayKey + ":" + key);
    if (keys.some(key => seen.has(key))) throw new Prisma.PrismaClientKnownRequestError("duplicate", { code: "P2002", clientVersion: "test" });
    keys.forEach(key => seen.add(key));
    return data;
  });
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "guest" })).not.toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "other" })).not.toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "guest", ipHash: "new-network" })).toBeNull();
  expect(await startVisit("echo", undefined, new Date("2026-12-15T16:00Z"), undefined, { ...entry, userId: "guest" })).not.toBeNull();
  h.settings.mockResolvedValue({ settings: { spiritVaultGuestNetworks: ["192.0.2.0/24"] } });
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "wifi-one" })).not.toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, userId: "wifi-two" })).not.toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, { ...entry, deviceDay: "2026-12-14" })).toBeNull();
});

it("counts and creates in one serializable transaction, including a retry at the boundary", async () => {
  h.count.mockResolvedValueOnce(9).mockResolvedValueOnce(10);
  h.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("conflict", { code: "P2034", clientVersion: "test" }));
  expect(await startVisit("echo", undefined, now, undefined, entry)).toBeNull();
  expect(h.create).toHaveBeenCalledOnce();
  expect(h.count).toHaveBeenCalledTimes(2);
  expect(h.count).toHaveBeenCalledWith({ where: { restaurantId: "echo", dayKey: "2026-12-14", outsideIpHash: "opaque-network" } });
  expect(h.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
});
it("allows ten new visits, denies the eleventh, and starts a fresh count on a new venue day", async () => {
  let count = 0;
  h.count.mockImplementation(async ({ where }) => where.dayKey === "2026-12-14" ? count : 0);
  h.create.mockImplementation(async ({ data }) => { count++; return data; });
  for (let i = 0; i < 10; i++) expect(await startVisit("echo", undefined, now, undefined, entry)).not.toBeNull();
  expect(await startVisit("echo", undefined, now, undefined, entry)).toBeNull();
  expect(await startVisit("echo", undefined, new Date("2026-12-15T16:00Z"), undefined, entry)).not.toBeNull();
  h.settings.mockResolvedValue({ settings: { spiritVaultGuestNetworks: ["192.0.2.0/24"] } });
  h.count.mockClear();
  expect(await startVisit("echo", undefined, now, undefined, entry)).not.toBeNull();
  expect(h.count).not.toHaveBeenCalled();
});

it("remembers the opening in visit activity without changing the saved bottles", async () => {
  h.visit.mockResolvedValueOnce({ ...visit, activity: { views: [{ slug: "rye", name: "Rye" }] } });
  await recordVisitActivity("echo", "visit", { kind: "reveal" });
  expect(h.visit).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ restaurantId: "echo", id: "visit" }) }));
  expect(h.bottles).not.toHaveBeenCalled();
  expect(h.update.mock.calls[0][0].data.activity).toMatchObject({ revealSeen: true, views: [{ slug: "rye", name: "Rye" }] });
});
