import { describe, expect, it } from "vitest";
import { loadGuestRecords } from "./load-guest-records";
import { DESSERT_ROWS, menuPlace, menuSheetHtml, shortNames } from "./menu-sheet";
import type { MenuRow } from "./printed-menu";

const row = (name: string, category: string, extra: Partial<MenuRow> = {}): MenuRow => ({ id: `spirit:${name}`, kind: "spirit", name, category,
  description: "", price: 10.5, serving: "1.5 oz", availability: "", pours: [], ...extra });
const html = (rows: MenuRow[]) => menuSheetHtml({ venue: "Stone Grille", version: "abc", rows });

describe("printed menu sheet", () => {
  it("gives every Vault category a real heading", () => {
    const lost = loadGuestRecords().filter(r => menuPlace(String(r.cat), String(r.style))[0] === "More Spirits");
    expect(lost.map(r => r.name)).toEqual([]);
  });
  it("sorts agave by style and keeps unknown categories on the menu", () => {
    expect(menuPlace("Agave", "Tequila Reposado Cristalino")[1]).toBe("Reposado");
    expect(menuPlace("Agave", "Tequila Añejo Cristalino")[1]).toBe("Añejo & Cristalino");
    expect(menuPlace("Agave", "Mezcal · Espadín")[1]).toBe("Mezcal");
    expect(html([row("Pierre Ferrand", "Cognac")])).toContain("Pierre Ferrand");
  });
  it("prints every row once, on two sheets, without changing prices", () => {
    const out = html([row("Buffalo Trace Kentucky Straight Bourbon", "Bourbon", { price: 12.5 }), row("Grey Goose Vodka", "Vodka"), ...DESSERT_ROWS]);
    expect(out.match(/class="sheet/g)).toHaveLength(2);
    expect(out.match(/class="row"/g)).toHaveLength(14);
    expect(out).toContain("<span>Buffalo Trace</span><b>12.50</b>");
  });
  it("keeps full names when shortening would make two bottles look the same", () => {
    expect(shortNames([{ name: "Acme Bourbon" }, { name: "Acme Straight Bourbon" }], /(\s+Straight)?\s+Bourbon$/).map(r => r.name))
      .toEqual(["Acme Bourbon", "Acme Straight Bourbon"]);
  });
  it("tags only unusual pours and escapes names", () => {
    const out = html([row("A", "Gin"), row("B", "Gin"), row("<b>C", "Gin", { serving: "1 oz", availability: "Limited" })]);
    expect(out).toContain('&lt;b&gt;C<em class="tag">1 oz · Limited</em>');
    expect(out).toContain("1.5 oz pours unless noted");
  });
});
