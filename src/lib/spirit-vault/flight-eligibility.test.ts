import { describe, it, expect } from "vitest";
import { flightAvailable } from "./availability";
describe("guest flight eligibility", () => {
  const item = (id: string) => ({
    venueSpiritId: id,
    venueSpirit: { recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" },
    spiritPour: {
      venueSpiritId: id,
      priceUsd: 14,
      pourSizeOz: 2,
      availability: "in stock",
    },
  });
  it("checks every pour, including the fifth", () => {
    const pours = ["1", "2", "3", "4", "5"].map(item);
    expect(flightAvailable(pours)).toBe(true);
    pours[4].spiritPour.availability = "SOLD_OUT";
    expect(flightAvailable(pours)).toBe(false);
  });
  it("rejects hidden, duplicate, missing and mismatched items", () => {
    const a = item("a"),
      b = item("b");
    expect(flightAvailable([a, a])).toBe(false);
    expect(flightAvailable([a, { ...b, spiritPour: null }])).toBe(false);
    expect(flightAvailable([a, { ...b, spiritPour: a.spiritPour }])).toBe(
      false,
    );
    b.venueSpirit.publicationStatus = "DRAFT";
    expect(flightAvailable([a, b])).toBe(false);
  });
  it("rejects missing price or size", () => {
    const a = item("a"),
      b = item("b");
    b.spiritPour.priceUsd = 0;
    expect(flightAvailable([a, b])).toBe(false);
    b.spiritPour.priceUsd = 10;
    b.spiritPour.pourSizeOz = 0;
    expect(flightAvailable([a, b])).toBe(false);
  });
});
