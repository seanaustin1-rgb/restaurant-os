import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/integrations/toast/client", () => ({
  toastFetch: vi.fn(async () => ({
    menus: [
      { name: "New Bar Menu", menuGroups: [{ name: "Bourbon Spirits**", menuItems: [{ name: "Buffalo Trace", guid: "bar-bt", price: 12.5 }] }] },
      {
        name: "Echos Spirits",
        menuGroups: [
          { name: "BOURBON", menuItems: [{ name: "Blantons", guid: "bl", price: 22 }] },
          { name: "AMARI & APERITIVO", menuItems: [{ name: "Averna", guid: "av", price: 11 }] },
          { name: "House Cocktails**", menuItems: [{ name: "Aperol Spritz", guid: "cx", price: 12 }] },
          { name: "ECHO Beers", menuItems: [{ name: "Guinness", guid: "gu", price: 7 }] },
          { name: "SIGNATURE TEQUILA UP", menuItems: [{ name: "1800 Anejo", guid: "up", price: 16 }] },
        ],
      },
    ],
  })),
}));

import { pullEchoSpiritBottles, pullToastBottles } from "./toast-pull";

describe("pullEchoSpiritBottles", () => {
  it("reads only bottle sections of the Echos Spirits menu", async () => {
    const rows = await pullEchoSpiritBottles();
    expect(rows.map((r) => r.guid).sort()).toEqual(["av", "bl"]);
    expect(rows.find((r) => r.guid === "bl")?.category).toBe("BOURBON");
  });
});

describe("pullToastBottles (unchanged)", () => {
  it("still reads the bar menu's Spirits** sections", async () => {
    expect((await pullToastBottles()).map((r) => r.guid)).toEqual(["bar-bt"]);
  });
});
