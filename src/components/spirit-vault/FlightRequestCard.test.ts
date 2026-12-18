import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlightRequestCard } from "./FlightRequestCard";
it("keeps completed flights visible, clearly marked and available to reprint", () => {
  const html = renderToStaticMarkup(createElement(FlightRequestCard, { restaurantId: "echo", entry: {
    id: "ticket", reference: "AB12", status: "PRINTED", createdAt: "2026-12-14T12:00:00Z", receivedAtLabel: "7:00 AM",
    receivedDate: "2026-12-14", carriedOver: false, handledAtLabel: "2026-12-14 · 7:05 AM", total: 20, pours: ["Rye", "Rum"],
  } }));
  expect(html).toContain("✓ Printed"); expect(html).toContain("7:05 AM"); expect(html).toContain("Reprint placemat");
  expect(html).not.toContain("Confirm printed"); expect(html).not.toContain("Cancel request");
});
