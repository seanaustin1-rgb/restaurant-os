import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { loadGuestRecords } from "./load-guest-records";
import { guestRecordToRows } from "./transform";

// The guest Vault (docs/spirit-vault/spirit-vault-prototype.html, shipped as a
// static page) filters by category tabs defined in CAT_GROUPS. A published
// category missing from every tab is reachable only under "All" — that hid all
// gin, vodka and amari until 2026-12-12. Guard it against the real data.
function readCatGroups(): Record<string, string[] | null> {
  const html = readFileSync(
    join(process.cwd(), "docs", "spirit-vault", "spirit-vault-prototype.html"),
    "utf8",
  );
  const m = html.match(/const CAT_GROUPS = (\{[\s\S]*?\n\});/);
  if (!m) throw new Error("CAT_GROUPS not found in spirit-vault-prototype.html");
  return new Function(`return (${m[1]});`)() as Record<string, string[] | null>;
}

describe("guest Vault category tabs", () => {
  const groups = readCatGroups();
  const tabCats = Object.entries(groups)
    .filter(([tab]) => tab !== "All")
    .flatMap(([, cats]) => cats ?? []);

  it("every published category lands in a non-All tab", () => {
    const published = new Set(
      loadGuestRecords()
        .map(guestRecordToRows)
        .filter(({ venueSpirit }) => venueSpirit.publicationStatus === "PUBLISHED")
        .map(({ definition }) => definition.category),
    );
    // Exact match: the page filters with a case-sensitive includes().
    const covered = new Set(tabCats);
    const missing = [...published].filter((c) => !covered.has(c));
    expect(missing).toEqual([]);
  });

  it("no category is claimed by two tabs", () => {
    expect(new Set(tabCats).size).toBe(tabCats.length);
  });
});
