import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ staff: vi.fn(), find: vi.fn(), update: vi.fn(), ready: vi.fn(), queue: vi.fn(), count: vi.fn() }));
vi.mock("@/lib/spirit-vault/printed-menu.server", () => ({ menuStaff: h.staff }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const x = vi.hoisted(() => ({ extend: vi.fn() }));
vi.mock("@/lib/spirit-vault/visit.server", () => ({ extendVisit: x.extend }));
vi.mock("@/lib/spirit-vault/echo-mat", () => ({ echoMat: () => "print HTML" }));
vi.mock("@/lib/spirit-vault/flight-queue.server", () => ({
  assertQueueReady: h.ready, readQueueSnapshot: (s: unknown) => s, loadFlightQueue: h.queue,
  QueueError: class extends Error {},
}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  guestFlightRequest: { findFirst: h.find, count: h.count },
  $transaction: async (fn: (tx: unknown) => unknown) => fn({
    guestFlightRequest: { findFirst: h.find, updateMany: h.update },
  }),
} }));
import { closeFlightRequest, extendGuestVisit } from "./actions";
import { GET as print } from "./print/route";
import { GET as status } from "./status/route";
beforeEach(() => {
  vi.resetAllMocks(); h.staff.mockResolvedValue({ restaurantId: "echo", userId: "staff" });
  h.find.mockResolvedValue({ snapshot: { name: "Flight" } }); h.update.mockResolvedValue({ count: 1 }); h.count.mockResolvedValue(1);
});
it("requires verified staff access for queue reads, print and completion", async () => {
  h.staff.mockResolvedValue(null);
  expect((await status(new Request("https://example.com/status?restaurantId=other"))).status).toBe(403);
  expect((await print(new Request("https://example.com/print?restaurantId=other&id=ticket"))).status).toBe(403);
  expect(await closeFlightRequest("other", "ticket", "PRINTED")).toHaveProperty("error");
  expect(h.find).not.toHaveBeenCalled(); expect(h.update).not.toHaveBeenCalled(); expect(h.queue).not.toHaveBeenCalled();
});
it("opens a tenant-scoped print without clearing the pending request", async () => {
  expect((await print(new Request("https://example.com/print?restaurantId=echo&id=ticket"))).status).toBe(200);
  expect(h.find).toHaveBeenCalledWith({ where: { id: "ticket", restaurantId: "echo", status: { not: "CANCELLED" } }, select: { snapshot: true, status: true } });
  expect(h.ready.mock.calls[0][0]).toBe("echo"); expect(h.update).not.toHaveBeenCalled();
});
it("reprints a completed snapshot without adding an order or repricing its history", async () => {
  h.find.mockResolvedValue({ status: "PRINTED", snapshot: { name: "Flight" } });
  expect((await print(new Request("https://example.com/print?restaurantId=echo&id=ticket"))).status).toBe(200);
  expect(h.ready).not.toHaveBeenCalled(); expect(h.update).not.toHaveBeenCalled();
});
it("requires explicit confirmation and rechecks prices before closing a pending ticket", async () => {
  await expect(closeFlightRequest("echo", "ticket", "PRINTED")).resolves.toEqual({});
  expect(h.update.mock.calls[0][0]).toMatchObject({ where: { id: "ticket", restaurantId: "echo", status: "PENDING" }, data: { status: "PRINTED", handledBy: "staff", printedAt: expect.any(Date) } });
  h.update.mockClear(); h.ready.mockRejectedValue(new Error("price changed"));
  expect(await closeFlightRequest("echo", "ticket", "PRINTED")).toHaveProperty("error");
  expect(h.update).not.toHaveBeenCalled();
});
it("does not confuse an unavailable queue with an empty queue", async () => {
  h.queue.mockRejectedValue(new Error("offline"));
  const response = await status(new Request("https://example.com/status?restaurantId=echo"));
  expect(response.status).toBe(503); expect(response.headers.get("cache-control")).toContain("no-store");
});
it("only venue staff can extend a guest visit, at their own venue", async () => {
  h.staff.mockResolvedValue(null);
  expect(await extendGuestVisit("other", "XYZ9K2")).toEqual({ error: "Staff access at this venue is required." });
  expect(x.extend).not.toHaveBeenCalled();
  h.staff.mockResolvedValue({ restaurantId: "echo", userId: "staff" });
  x.extend.mockResolvedValue({ expiresAt: new Date("2026-12-20T23:00:00Z") });
  expect(await extendGuestVisit("echo", "XYZ9K2")).toEqual({ until: "2026-12-20T23:00:00.000Z" });
  expect(x.extend).toHaveBeenCalledWith("echo", "XYZ9K2", "staff");
});

it("attributes cancellation to the authenticated staff member without printing", async () => {
  await expect(closeFlightRequest("echo", "ticket", "CANCELLED")).resolves.toEqual({});
  expect(h.update).toHaveBeenCalledWith({
    where: { id: "ticket", restaurantId: "echo", status: "PENDING" },
    data: { status: "CANCELLED", handledBy: "staff", printedAt: null },
  });
  expect(h.ready).not.toHaveBeenCalled();
});
