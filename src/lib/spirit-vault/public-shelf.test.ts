import { expect, it } from "vitest";
import { publicShelf } from "./public-shelf";
const row = {
  restaurantId: "echo",
  recordStatus: "PUBLISHED",
  publicationStatus: "PUBLISHED",
  price: 22,
  notes: "private",
  definition: {
    brand: "Sample",
    expression: "Rye",
    category: "Rye",
    displayName: null,
  },
};
it("limits the Echo teaser to names and categories from the approved venue", () => {
  expect(
    publicShelf("echo", [
      row,
      { ...row, restaurantId: "other" },
      { ...row, publicationStatus: "DRAFT" },
      { ...row, recordStatus: "DRAFT" },
    ]),
  ).toEqual({ spirits: [{ name: "Sample Rye", sub: "Rye", cat: "american" }] });
});
it("stops rather than silently losing bottles", () => {
  expect(() => publicShelf("echo", [])).toThrow();
  expect(() =>
    publicShelf("echo", [
      { ...row, definition: { ...row.definition, category: "Unknown" } },
    ]),
  ).toThrow();
});
