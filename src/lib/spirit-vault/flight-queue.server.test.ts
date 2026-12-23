import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
const h = vi.hoisted(() => ({ previous: vi.fn(), count: vi.fn(), create: vi.fn(), listings: vi.fn(), venue: vi.fn(), transaction: vi.fn(), rows: vi.fn(), visit: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: h.transaction, venueSpirit: { findMany: h.listings },
  guestFlightRequest: { count: h.count, findMany: h.rows },
} }));
vi.mock("./flight-bottle", () => ({ bottleFromListing: (v: { bottle: unknown }) => v.bottle }));
import { assertQueueReady, queueInput, readQueueSnapshot, submitGuestFlight, loadFlightQueue, loadFlightHistory } from "./flight-queue.server";
import { FLIGHT_PRICING_FORMULA_VERSION } from "./flight-pricing";
const input = { slugs: ["rye", "rum"], requestKey: "01234567-89ab-cdef-0123-456789abcdef", expectedTotal: 11.5 };
const bottles = input.slugs.map(slug => ({ slug, name: slug, category: slug, style: null, proof: null, origin: null,
  topNotes: ["Vanilla"], itemNote: null, taste: null, body: 5, flavor: {}, proofN: null, menu: { priceUsd: 10, pourSizeOz: 1.5 } }));
const snapshot = { version: 1 as const, name: "Flight ABC", venueName: "Echo", total: 11.5, formulaVersion: FLIGHT_PRICING_FORMULA_VERSION, pours: bottles };
beforeEach(() => {
  vi.resetAllMocks();
  h.previous.mockResolvedValue(null); h.count.mockResolvedValue(0); h.create.mockResolvedValue({}); h.venue.mockResolvedValue({ name: "Echo" });
  h.listings.mockResolvedValue(bottles.map(bottle => ({ slug: bottle.slug, bottle })));
  h.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({
    guestFlightRequest: { findUnique: h.previous, count: h.count, create: h.create },
    venueSpirit: { findMany: h.listings }, restaurant: { findUniqueOrThrow: h.venue }, vaultVisit: { findFirst: h.visit },
  }));
});
describe("durable guest flight requests", () => {
  it("stores the server-priced lineup in order and returns a reference only after storage", async () => {
    const result = await submitGuestFlight("echo", input, "192.0.2.1");
    expect(result).toEqual({ reference: expect.stringMatching(/^[A-F0-9]{8}$/), total: 11.5 });
    const data = h.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ restaurantId: "echo", requestKey: input.requestKey,
      snapshot: { pours: bottles, total: 11.5, formulaVersion: FLIGHT_PRICING_FORMULA_VERSION } });
    expect(JSON.stringify(data)).not.toContain("192.0.2.1");
    expect(data).not.toHaveProperty("visitId");
    expect(h.create.mock.calls[0][0].select).toEqual({ id: true });
    expect(h.previous.mock.calls[0][0].select).not.toHaveProperty("visitId");
    expect(h.listings.mock.calls[0][0].where).toEqual({ restaurantId: "echo", slug: { in: input.slugs }, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" });
    expect(h.transaction.mock.calls[0][1]).toEqual({ isolationLevel: "Serializable" });
    // A lost success response can be retried without a duplicate ticket, even after printing.
    h.previous.mockResolvedValue({ ...data, status: "PRINTED" });
    expect(await submitGuestFlight("echo", input, "192.0.2.1")).toEqual(result);
    expect(h.create).toHaveBeenCalledTimes(1);
  });
  it("rejects reused request keys with different contents or cancellation", async () => {
    await submitGuestFlight("echo", input, "ip");
    const data = h.create.mock.calls[0][0].data;
    h.previous.mockResolvedValue({ ...data, status: "CANCELLED" });
    await expect(submitGuestFlight("echo", input, "ip")).rejects.toMatchObject({ status: 409 });
    h.previous.mockResolvedValue({ ...data, status: "PENDING" });
    await expect(submitGuestFlight("echo", { ...input, slugs: ["rum", "rye"] }, "ip")).rejects.toMatchObject({ status: 409 });
  });
  it("rejects unavailable or cross-venue selections and stale guest prices", async () => {
    h.listings.mockResolvedValueOnce([{ slug: "rye", bottle: bottles[0] }]);
    await expect(submitGuestFlight("echo", input, "ip")).rejects.toMatchObject({ status: 409 });
    await expect(submitGuestFlight("echo", { ...input, expectedTotal: 1 }, "ip")).rejects.toMatchObject({ status: 409 });
    expect(h.create).not.toHaveBeenCalled();
  });
  it("limits bursts and never reports success on a failed database write", async () => {
    h.count.mockResolvedValueOnce(5);
    await expect(submitGuestFlight("echo", input, "ip")).rejects.toMatchObject({ status: 429 });
    h.create.mockRejectedValue(new Error("database offline"));
    await expect(submitGuestFlight("echo", input, "ip")).rejects.toThrow("database offline");
  });
  it("retries serialization and uniqueness conflicts with the same request key", async () => {
    h.transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("conflict", { code: "P2034", clientVersion: "5.22" }));
    await submitGuestFlight("echo", input, "ip");
    expect(h.transaction).toHaveBeenCalledTimes(2);
    expect(h.create).toHaveBeenCalledTimes(1);
  });
  it.each([null, {}, { ...input, slugs: ["rye", "rye"] }, { ...input, slugs: ["one"] },
    { ...input, slugs: ["1", "2", "3", "4", "5"] }, { ...input, expectedTotal: NaN }, { ...input, requestKey: "bad" }])("rejects invalid payload %j", value => {
    expect(() => queueInput(value)).toThrow();
  });
  it("blocks printing after a price, source-size, availability or formula change", async () => {
    await expect(assertQueueReady("echo", snapshot)).resolves.toBeUndefined();
    h.listings.mockResolvedValueOnce([{ slug: "rye", bottle: null }]);
    await expect(assertQueueReady("echo", snapshot)).rejects.toMatchObject({ status: 409 });
    h.listings.mockResolvedValueOnce(bottles.map(b => ({ slug: b.slug, bottle: { ...b, menu: { ...b.menu, priceUsd: 11 } } })));
    await expect(assertQueueReady("echo", snapshot)).rejects.toMatchObject({ status: 409 });
    await expect(assertQueueReady("echo", { ...snapshot, formulaVersion: "old" })).rejects.toMatchObject({ status: 409 });
  });
  it("returns only the tenant's pending queue without internal hashes or guest identifiers", async () => {
    h.count.mockResolvedValue(1);
    h.rows.mockResolvedValueOnce([{ id: "ticket", reference: "ABC", status: "PENDING", createdAt: new Date("2026-12-14T12:00:00Z"), snapshot, rateKey: "private" }]).mockResolvedValueOnce([]);
    expect(await loadFlightQueue("echo", new Date("2026-12-14T16:00:00Z"))).toEqual({ pending: 1, completed: [], entries: [{ id: "ticket", reference: "ABC", status: "PENDING", createdAt: "2026-12-14T12:00:00.000Z", receivedAtLabel: "7:00 AM", receivedDate: "2026-12-14", carriedOver: false, handledAtLabel: null, total: 11.5, pours: ["rye", "rum"] }] });
    expect(h.rows.mock.calls[0][0].where).toEqual({ restaurantId: "echo", status: "PENDING" });
    expect(h.rows.mock.calls[0][0].select).toHaveProperty("snapshot", true);
    expect(h.rows.mock.calls[0][0].select).not.toHaveProperty("visitId");
    expect(() => readQueueSnapshot({ ...snapshot, pours: [] })).toThrow();
  });
});

it("links only an active server-derived venue visit and honors the separate placemat-name choice", async () => {
  h.visit.mockResolvedValueOnce(null);
  await expect(submitGuestFlight("echo", input, "ip", { visitId: "expired" })).rejects.toMatchObject({ status: 403 });
  expect(h.create).not.toHaveBeenCalled();
  h.visit.mockResolvedValue({ id: "active", guest: { displayName: "Sean", vaultPreferences: [{ showNameOnFlights: true }] } });
  await submitGuestFlight("echo", input, "ip", { visitId: "active" });
  expect(h.visit.mock.calls[1][0].where).toMatchObject({ id: "active", restaurantId: "echo", revokedAt: null, expiresAt: { gt: expect.any(Date) } });
  expect(h.create.mock.calls[0][0].data).toMatchObject({ visitId: "active", snapshot: { guestName: "Sean" } });
  h.visit.mockResolvedValue({ id: "active", guest: { displayName: "Sean", vaultPreferences: [] } });
  await submitGuestFlight("echo", input, "ip", { visitId: "active" });
  expect(h.create.mock.calls[1][0].data.snapshot).not.toHaveProperty("guestName");
});

it("keeps unfinished requests across service-day rollover while moving earlier completed requests into history", async () => {
  h.rows.mockResolvedValueOnce([{ id: "old", reference: "ABC", status: "PENDING", createdAt: new Date("2026-12-13T12:00:00Z"), snapshot }]).mockResolvedValueOnce([]);
  const result = await loadFlightQueue("echo", new Date("2026-12-14T16:00:00Z"));
  expect(result.entries[0].carriedOver).toBe(true);
  expect(h.rows.mock.calls[1][0].where).toMatchObject({ restaurantId: "echo", status: { in: ["PRINTED", "CANCELLED"] }, updatedAt: { gte: new Date("2026-12-14T09:00:00Z") } });
});
it("filters history by venue, code and a DST-safe venue date", async () => {
  h.rows.mockResolvedValue([]);
  await loadFlightHistory("echo", { code: "ab12", date: "2026-03-08", page: "1" }, new Date("2026-12-14T16:00:00Z"));
  expect(h.rows.mock.calls[0][0]).toMatchObject({ where: { restaurantId: "echo", status: { in: ["PRINTED", "CANCELLED"] },
    reference: { contains: "AB12" }, updatedAt: { gte: new Date("2026-03-08T08:00:00Z"), lt: new Date("2026-03-09T08:00:00Z") } }, skip: 50, take: 51 });
});
it("bounds history to twelve months and rejects invalid filters without reading", async () => {
  h.rows.mockResolvedValue([]);
  await expect(loadFlightHistory("echo", { date: "2026-02-30" })).rejects.toThrow(/valid date/);
  expect(h.rows).not.toHaveBeenCalled();
  await loadFlightHistory("echo", {}, new Date("2026-12-14T16:00:00Z"));
  expect(h.rows.mock.calls[0][0].where.updatedAt.gte).toEqual(new Date("2025-12-14T16:00:00Z"));
});
