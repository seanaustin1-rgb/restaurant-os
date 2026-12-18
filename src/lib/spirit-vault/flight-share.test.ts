import { expect, it } from "vitest";
import { flightShareText } from "./flight-share";
import type { QueueSnapshot } from "./flight-queue.server";
it("shares selected tasting content without account identity, prices or credentials by default", () => {
  const flight = { name: "PRIVATE-NAME Flight ABC12345", venueName: "Echo", total: 99.99, guestName: "PRIVATE-NAME",
    pours: [{ name: "Rye", tasting: { nose: "Honey", palate: "Spice", finish: "Long" } }] } as QueueSnapshot;
  const text = flightShareText(flight);
  expect(text).toContain("Rye"); expect(text).toContain("Honey"); expect(text).not.toMatch(/PRIVATE-NAME|ABC12345|99.99/);
  expect(flightShareText(flight, "Sean")).toContain("Sean's tasting flight");
});
