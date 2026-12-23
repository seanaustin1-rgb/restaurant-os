import { it, expect } from "vitest";
import { byFamily, guidedOptions, suggestFlight } from "./flight-guide";
const make = (
  slug: string,
  priceUsd: number,
  category = "Bourbon",
  note = "Vanilla",
) => ({
  slug,
  category,
  style: slug,
  topNotes: [note],
  menu: { priceUsd, pourSizeOz: 1.5 },
});
const pool = [
  make("expensive", 80),
  make("one", 10),
  make("two", 12),
  make("three", 14),
  make("four", 16),
  make("other", 8, "Rum"),
  make("different", 6, "Rye", "Smoke"),
];
it("filters by tasting note and family, reserving budget for every pour", () => {
  const r = suggestFlight(pool, [], 0, 1, 3, 21);
  expect(r?.total).toBe(21);
  expect(r?.picked.map((b) => b.slug)).toEqual(["one", "two", "three"]);
  expect(r?.reasons).toEqual(["Vanilla", "Vanilla", "Vanilla"]);
});
it("never silently expands the guest's budget or preferences", () => {
  expect(suggestFlight(pool, [], 0, 1, 4, 25)).toBeNull();
  expect(suggestFlight(pool, [], 3, 1, 3, 0)).toBeNull();
});
it("keeps an existing choice and counts it against the total", () => {
  const r = suggestFlight(pool, [pool[5]], 0, 1, 4, 25.5);
  expect(r?.picked[0]).toBe(pool[5]);
  expect(r?.total).toBe(25.5);
  expect(new Set(r?.picked).size).toBe(4);
});

it("keeps room for remaining pours and respects existing picks", () => {
  expect(guidedOptions(pool, [], 0, 1, 3, 21)).toEqual(pool.slice(1, 4));
  expect(guidedOptions(pool, [pool[1]], 0, 1, 3, 21)).toEqual(pool.slice(2, 4));
  expect(guidedOptions(pool, [pool[5]], 0, 1, 4, 25.5)).toEqual(pool.slice(1, 4));
  expect(guidedOptions(pool, [], 0, 1, 3, 0)).toEqual(pool.slice(0, 5));
});

it("includes the premium and upward rounding when enforcing a budget", () => {
  expect(suggestFlight(pool, [], 0, 1, 3, 20)).toBeNull();
  expect(guidedOptions(pool, [], 0, 1, 3, 20)).toEqual([]);
});

it("lists whiskey before agave without dropping or reshuffling anything", () => {
  const list = ["Agave", "Amaro", "Bourbon", "Unknown", "Gin", "Scotch", "Rum", "Blended"].map(category => ({ category }));
  expect(byFamily(list).map(b => b.category)).toEqual(["Bourbon", "Scotch", "Blended", "Agave", "Rum", "Gin", "Amaro", "Unknown"]);
  expect(list[0].category).toBe("Agave");
});
