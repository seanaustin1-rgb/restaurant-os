import { describe, expect, it } from "vitest";
import {
  calculateFlightLinePriceCents,
  calculateFlightPricing,
  menuFlight,
  FLIGHT_PRICING_FORMULA_VERSION,
} from "./flight-pricing";

describe("Spirit Vault flight pricing", () => {
  it("prices each selected spirit as a 1 oz pour from its source pour", () => {
    expect(
      calculateFlightLinePriceCents({
        id: "pour_1",
        venueSpiritId: "venue_1",
        priceUsd: 14,
        pourSizeOz: 2,
      }),
    ).toBe(700);
  });

  it("prices 1 oz flights with the premium and reconciled line amounts", () => {
    const pricing = calculateFlightPricing([
      {
        id: "pour_1",
        venueSpiritId: "venue_1",
        priceUsd: "14.00",
        pourSizeOz: "2.0",
      },
      {
        id: "pour_2",
        venueSpiritId: "venue_2",
        priceUsd: "18.00",
        pourSizeOz: "1.5",
      },
    ]);

    expect(pricing).toEqual({
      formulaVersion: FLIGHT_PRICING_FORMULA_VERSION,
      totalPriceUsd: 22,
      lines: [
        { venueSpiritId: "venue_1", spiritPourId: "pour_1", linePriceUsd: 8.11 },
        { venueSpiritId: "venue_2", spiritPourId: "pour_2", linePriceUsd: 13.89 },
      ],
    });
  });

  it("rejects unpriced source pours", () => {
    expect(() =>
      calculateFlightLinePriceCents({
        id: "pour_1",
        venueSpiritId: "venue_1",
        priceUsd: null,
        pourSizeOz: 2,
      }),
    ).toThrow(/priced source pour/i);
  });
});

it("applies the premium to the rounded base and reconciles the lines", () => {
  const price = (prices: number[]) =>
    calculateFlightPricing(
      prices.map((priceUsd, i) => ({
        id: String(i),
        venueSpiritId: String(i),
        priceUsd,
        pourSizeOz: 1.5,
      })),
    );
  const three = price([9.25, 11.25, 12.25]);
  expect(three.totalPriceUsd).toBe(19);
  expect(three.lines.map((l) => l.linePriceUsd)).toEqual([5.37, 6.53, 7.1]);
  expect(price([10, 12, 14, 16]).totalPriceUsd).toBe(30);
  expect(price([12, 12, 12, 12, 12]).totalPriceUsd).toBe(46);
});

it.each([
  [19.99, 23],
  [20, 23],
  [20.01, 23.5],
])("rounds a $%s base up to $%s after the premium", (base, expected) => {
  expect(menuFlight([{ priceUsd: base, pourSizeOz: 1 }]).total).toBe(expected);
});

it("prices Sean's example at $20 and keeps incomplete selections in target serving sizes", () => {
  const pours = [10.75, 13.5, 10].map(priceUsd => ({priceUsd, pourSizeOz: 1.5}));
  expect(menuFlight(pours)).toMatchObject({size: 0.75, total: 20});
  expect(menuFlight(pours.slice(0, 1), 3)).toMatchObject({size: 0.75, total: 6.5});
  expect(menuFlight([])).toMatchObject({total: 0, amounts: []});
});

it.each([2, 3, 4, 5])("keeps every %i-pour total in half dollars with matching line amounts", count => {
  const quote = menuFlight([9.25, 11.25, 12.25, 10.75, 8].slice(0, count)
    .map(priceUsd => ({priceUsd, pourSizeOz: 1.5})));
  expect(Number.isInteger(quote.total * 2)).toBe(true);
  expect(quote.amounts.reduce((sum, amount) => sum + Math.round(amount * 100), 0))
    .toBe(Math.round(quote.total * 100));
});
