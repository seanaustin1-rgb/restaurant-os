import { expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlightRequestCard, PrintCheck } from "./FlightRequestCard";
it("keeps completed flights visible, clearly marked and available to reprint", () => {
  const html = renderToStaticMarkup(createElement(FlightRequestCard, { restaurantId: "echo", entry: {
    id: "ticket", reference: "AB12", status: "PRINTED", createdAt: "2026-12-14T12:00:00Z", receivedAtLabel: "7:00 AM",
    receivedDate: "2026-12-14", carriedOver: false, handledAtLabel: "2026-12-14 · 7:05 AM", total: 20, pours: ["Rye", "Rum"],
  } }));
  expect(html).toContain("✓ Printed"); expect(html).toContain("7:05 AM"); expect(html).toContain("Reprint placemat");
  expect(html).not.toContain("Already printed"); expect(html).not.toContain("Cancel request");
});

it("lets staff mark a waiting flight printed even after a page refresh", () => {
  const html = renderToStaticMarkup(createElement(FlightRequestCard, { restaurantId: "echo", confirmPrinted: () => {}, cancel: () => {}, entry: {
    id: "ticket", reference: "AB12", status: "PENDING", createdAt: "2026-12-14T12:00:00Z", receivedAtLabel: "7:00 AM",
    receivedDate: "2026-12-14", carriedOver: false, handledAtLabel: null, total: 20, pours: ["Rye", "Rum"],
  } as never }));
  expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Already printed/);
  expect(html).not.toContain("Did it print?");
});
it("asks whether it printed, and only yes marks it", () => {
  const yes = vi.fn(), no = vi.fn();
  const panel = PrintCheck({ reference: "AB12", busy: false, yes, no });
  const [question, yesButton, noButton] = panel.props.children;
  expect(question.props.children).toBe("Did it print?");
  noButton.props.onClick(); expect(no).toHaveBeenCalledOnce(); expect(yes).not.toHaveBeenCalled();
  yesButton.props.onClick(); expect(yes).toHaveBeenCalledOnce();
  expect(renderToStaticMarkup(PrintCheck({ reference: "AB12", busy: true, yes, no })).match(/disabled=""/g)).toHaveLength(2);
});
