import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/integrations/toast/client", () => ({
  toastFetch: vi.fn(async () => ({
    menus: [
      {
        menuGroups: [
          { name: "Bourbon Spirits**", menuItems: [{ name: "Buffalo Trace", guid: "bt", price: 12.5 }] },
          {
            name: "Echos Reserve Spirits",
            menuGroups: [{ name: "Bourbon", menuItems: [{ name: "Blantons", guid: "bl", price: 22 }] }],
          },
          { name: "Echos Spirits", menuItems: [{ name: "Eagle Rare", guid: "er", price: 15 }] },
          { name: "Beer", menuItems: [{ name: "IPA", guid: "ipa", price: 7 }] },
        ],
      },
    ],
  })),
}));

import { pullToastBottles } from "./toast-pull";

describe("pullToastBottles", () => {
  it("reads Spirits** groups and either Echo group name, nothing else", async () => {
    const rows = await pullToastBottles();
    expect(rows.map((r) => r.guid).sort()).toEqual(["bl", "bt", "er"]);
    expect(rows.find((r) => r.guid === "bl")?.category).toBe("Bourbon");
  });
});
