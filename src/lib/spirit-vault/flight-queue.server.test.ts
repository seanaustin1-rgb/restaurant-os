import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
const h = vi.hoisted(() => ({ previous: vi.fn(), count: vi.fn(), create: vi.fn(), listings: vi.fn(), venue: vi.fn(), transaction: vi.fn(), rows: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: h.transaction, venueSpirit: { findMany: h.listings },
  guestFlightRequest: { count: h.count, findMany: h.rows },
} }));
vi.mock("./flight-bottle", () => ({ bottleFromListing: (v: { bottle: unknown }) => v.bottle }));
import { assertQueueReady, queueInput, readQueueSnapshot, submitGuestFlight, loadFlightQueue } from "./flight-queue.server";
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
    venueSpirit: { findMany: h.listings }, restaurant: { findUniqueOrThrow: h.venue },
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
    h.rows.mockResolvedValue([{ id: "ticket", reference: "ABC", createdAt: new Date("2026-12-14T12:00:00Z"), snapshot, rateKey: "private" }]);
    expect(await loadFlightQueue("echo")).toEqual({ pending: 1, entries: [{ id: "ticket", reference: "ABC", createdAt: "2026-12-14T12:00:00.000Z", receivedAtLabel: "7:00 AM", total: 11.5, pours: ["rye", "rum"] }] });
    expect(h.rows.mock.calls[0][0].where).toEqual({ restaurantId: "echo", status: "PENDING" });
    expect(() => readQueueSnapshot({ ...snapshot, pours: [] })).toThrow();
  });
});
