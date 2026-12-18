import { expect, it } from "vitest";
import { bottleFromListing } from "./flight-bottle";
import type { VaultListingInput } from "./vault-payload";
const listing: VaultListingInput = {
  id: "bottle", slug: "rye", recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED",
  definition: { slug: "rye", verificationStatus: "VERIFIED", brand: "Rye", category: "Rye", ageText: "6 years",
    distilleryName: "Echo Distillery", region: "Virginia", country: "USA", topNotes: ["Oak", "Pending", "Honey"],
    tasting: { nose: "Producer oak", palate: "Caramel", finish: "Long" } },
  overrides: { tasting: { nose: "Sean's honey", palate: "Rich", finish: "Long" } },
  offers: [{ isPrimary: true, priceUsd: 12, pourSizeOz: 1.5 }],
};
it("carries effective published notes, age and distillery-region into custom flights", () => {
  expect(bottleFromListing(listing)).toMatchObject({ age: "6 years", origin: "Echo Distillery · Virginia",
    tasting: { nose: "Sean's honey", palate: "Rich", finish: "Long" }, topNotes: ["Oak", "Honey"] });
});
it("excludes an unavailable or unpriced primary pour instead of silently substituting another", () => {
  expect(bottleFromListing({ ...listing, offers: [{ isPrimary: true, priceUsd: 12, pourSizeOz: 1.5, availability: "SOLD_OUT" },
    { isPrimary: false, priceUsd: 10, pourSizeOz: 1 }] })).toBeNull();
  expect(bottleFromListing({ ...listing, offers: [{ isPrimary: true, priceUsd: null, pourSizeOz: 1.5 }] })).toBeNull();
});
