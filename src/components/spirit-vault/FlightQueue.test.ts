import { expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("@/app/admin/spirit-vault/queue/actions", () => ({ closeFlightRequest: vi.fn() }));
import { FlightQueue } from "./FlightQueue";
it("renders the identical received time on server and browser regardless of their timezone", () => {
  const initial = { pending: 1, completed: [], entries: [{ id: "ticket", reference: "ABC", status: "PENDING", createdAt: "2026-12-14T15:59:00.000Z", receivedAtLabel: "10:59 AM", receivedDate: "2026-12-14", carriedOver: false, handledAtLabel: null, total: 32, pours: ["Rye", "Rum"] }] };
  const old = process.env.TZ;
  try {
    process.env.TZ = "UTC"; const server = renderToStaticMarkup(createElement(FlightQueue, { restaurantId: "echo", initial }));
    process.env.TZ = "America/New_York"; const browser = renderToStaticMarkup(createElement(FlightQueue, { restaurantId: "echo", initial }));
    expect(browser).toBe(server); expect(server).toContain("10:59 AM"); expect(server).toContain("Check now");
  } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
});
