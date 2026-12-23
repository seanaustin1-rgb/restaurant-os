import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ findMany: vi.fn(), updateMany: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { vaultVisit: { findMany: h.findMany, updateMany: h.updateMany } } }));
import { extendVisit } from "./visit.server";
import { canExtendVisit, visitRef } from "./visit";

const now = new Date("2026-12-20T22:00:00Z");
const H = 3600000;
const visit = (startOffsetH: number, lengthH: number) => {
  const startedAt = new Date(now.getTime() - startOffsetH * H);
  return { id: "cmabc123xyz9k2", startedAt, expiresAt: new Date(startedAt.getTime() + lengthH * H), revokedAt: null };
};
beforeEach(() => { vi.clearAllMocks(); h.updateMany.mockResolvedValue({ count: 1 }); });

describe("staff visit extension", () => {
  it("shows the last six characters as the visit code", () => {
    expect(visitRef("cmabc123xyz9k2")).toBe("XYZ 9K2");
  });

  it("adds one hour to an active visit, scoped to venue, today and the code", async () => {
    const v = visit(3, 4); // 1 hour left
    h.findMany.mockResolvedValue([v]);
    const r = await extendVisit("echo", " xyz 9k2 ", "bartender", now);
    expect(h.findMany.mock.calls[0][0].where).toMatchObject({ restaurantId: "echo", revokedAt: null, id: { endsWith: "xyz9k2" } });
    expect(r).toEqual({ expiresAt: new Date(v.expiresAt.getTime() + H) });
    expect(h.updateMany.mock.calls[0][0].data).toEqual({ expiresAt: new Date(v.expiresAt.getTime() + H), extendedBy: "bartender", extendedAt: now });
    // Guarded on the old expiry so a double tap can't add two hours.
    expect(h.updateMany.mock.calls[0][0].where).toMatchObject({ id: v.id, restaurantId: "echo", expiresAt: v.expiresAt });
  });

  it("reopens a visit that just ran out for one hour from now", async () => {
    h.findMany.mockResolvedValue([visit(4.5, 4)]); // ended 30 minutes ago
    const r = await extendVisit("echo", "XYZ9K2", "bartender", now);
    expect(r).toEqual({ expiresAt: new Date(now.getTime() + H) });
  });

  it("allows only one extension per visit", async () => {
    const v = visit(3, 5);
    expect(canExtendVisit(v)).toBe(false);
    h.findMany.mockResolvedValue([v]);
    expect(await extendVisit("echo", "XYZ9K2", "bartender", now)).toEqual({ error: "This visit already has its extra hour." });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("rejects bad, unknown or ambiguous codes without writing", async () => {
    expect("error" in await extendVisit("echo", "12", "bartender", now)).toBe(true);
    h.findMany.mockResolvedValue([]);
    expect("error" in await extendVisit("echo", "O01 IL1", "bartender", now)).toBe(true);
    expect(h.findMany.mock.lastCall?.[0].where.id).toEqual({ endsWith: "o01il1" });
    expect("error" in await extendVisit("echo", "ZZZZZZ", "bartender", now)).toBe(true);
    h.findMany.mockResolvedValue([visit(1, 4), visit(1, 4)]);
    expect("error" in await extendVisit("echo", "XYZ9K2", "bartender", now)).toBe(true);
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("loses a double tap: the second update matches nothing", async () => {
    h.findMany.mockResolvedValue([visit(3, 4)]);
    h.updateMany.mockResolvedValue({ count: 0 });
    expect(await extendVisit("echo", "XYZ9K2", "bartender", now)).toEqual({ error: "This visit already has its extra hour." });
  });
});
