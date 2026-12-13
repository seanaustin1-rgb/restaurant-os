import { describe, it, expect } from "vitest";
import { menuPrintStatus, menuSignature, readMenuPrintRecord, type MenuRow, type MenuSnapshot } from "./printed-menu";

const bottle: MenuRow = { id: "spirit:one", kind: "spirit", name: "Rye", category: "Whiskey",
  description: "", price: 10.75, serving: "1.5 oz", availability: "In stock", pours: [] };
const snapshot: MenuSnapshot = { version: 1, venue: "Echo", rows: [bottle] };
const printed = { snapshot, printedAt: "2026-12-13T15:00:00.000Z", printedBy: "staff" };

describe("printed menu freshness", () => {
  it("requires a confirmed baseline and stays current across JSONB key ordering", () => {
    expect(menuPrintStatus(snapshot, null).needsPrint).toBe(true);
    // Postgres JSONB may reorder every object's keys. Construct that explicitly.
    const reordered: MenuSnapshot = { ...snapshot,
      rows: snapshot.rows.map(row => Object.fromEntries(Object.entries(row).reverse()) as MenuRow) };
    expect(menuSignature(reordered)).toBe(menuSignature(snapshot));
    expect(menuPrintStatus(reordered, printed)).toMatchObject({ needsPrint: false, changed: 0, prices: 0 });
  });

  it.each([
    [{ ...bottle, price: 11 }, { prices: 1, changed: 0 }],
    [{ ...bottle, availability: "Limited stock" }, { prices: 0, changed: 1 }],
    [{ ...bottle, serving: "2 oz" }, { changed: 1 }],
    [{ ...bottle, name: "Single Barrel Rye" }, { changed: 1 }],
  ])("flags material changes to %o", (row, expected) => {
    expect(menuPrintStatus({ ...snapshot, rows: [row] }, printed)).toMatchObject({ needsPrint: true, ...expected });
  });

  it("flags stock removals, returns and publication changes represented in the printed rows", () => {
    expect(menuPrintStatus({ ...snapshot, rows: [] }, printed)).toMatchObject({ needsPrint: true, removed: 1 });
    expect(menuPrintStatus(snapshot, { ...printed, snapshot: { ...snapshot, rows: [] } })).toMatchObject({ needsPrint: true, added: 1 });
  });

  it("detects house-flight lineups, but ignores query order and nonprinted metadata", () => {
    const flight: MenuRow = { ...bottle, id: "flight:one", kind: "flight", pours: ["Rye", "Rum"] };
    const before = { ...snapshot, rows: [bottle, flight] };
    expect(menuSignature({ ...snapshot, rows: [flight, bottle] })).toBe(menuSignature(before));
    expect(menuPrintStatus({ ...snapshot, rows: [bottle, { ...flight, pours: ["Rum", "Rye"] }] }, { ...printed, snapshot: before }))
      .toMatchObject({ needsPrint: true, changed: 1 });
  });

  it("treats missing or malformed confirmation as unconfirmed", () => {
    expect(readMenuPrintRecord(null)).toBeNull();
    expect(readMenuPrintRecord({ printed: { ...printed, snapshot: { version: 2 } } })).toBeNull();
    expect(readMenuPrintRecord({ printed: { ...printed, snapshot: { ...snapshot, rows: [{}] } } })).toBeNull();
    expect(readMenuPrintRecord({ printed })).toEqual(printed);
  });
});
