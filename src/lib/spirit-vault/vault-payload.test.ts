import { describe, expect, it } from "vitest";
import { listingToVaultRecord, buildVaultPayloadScript, tastingNote, type VaultListingInput } from "./vault-payload";

const baseListing: VaultListingInput = {
  id: "venue-1",
  slug: "sample-rye",
  whyWeCarry: null,
  seanShort: "Ask for it neat.",
  notes: null,
  recordStatus: "PUBLISHED",
  publicationStatus: "PUBLISHED",
  definition: {
    slug: "sample-rye",
    verificationStatus: "SOURCED",
    sourcingLimitations: ["Staff-only research note"],
    brand: "Sample",
    expression: "Rye",
    displayName: "Sample Rye",
    category: "Rye",
    style: "Straight Rye Whiskey",
    proofN: { toString: () => "99.5" },
    proofDisplay: null,
    ageText: "5 yr",
    body: 6,
    finish: 7,
    flavor: { Sweet: 4, Oak: 5, Spice: 8, Fruit: 3, Smoke: 1, Earth: 3, Herbal: 4 },
    topNotes: ["Rye spice", "Dark fruit", "Oak"],
    whyShort: "A focused rye pour.",
    why: "Built for rye drinkers.",
    knowledgeReviewedAt: "2026-07-30",
  },
  offers: [
    {
      isPrimary: true,
      priceUsd: { toString: () => "12.50" },
      pourSizeOz: { toString: () => "1.5" },
      pourLabel: "1.5 oz pour",
      toastItemGuid: "toast-guid",
      availability: "In stock",
      priceIsTemporary: false,
      priceProvenance: "Toast menu.",
      commerceSource: "TOAST",
      syncedAt: "2026-07-30",
    },
  ],
};

describe("listingToVaultRecord", () => {
  it("omits the availability chip unless the venue has a recorded value", () => {
    const input = { ...baseListing, offers: [{ ...baseListing.offers[0], availability: null }] };
    expect(listingToVaultRecord(input).status).toEqual([]);
    expect(listingToVaultRecord(baseListing).status).toEqual([{ k: "published", t: "On the shelf" }]);
  });

  it("composes canonical rows into the guest engine contract", () => {
    const record = listingToVaultRecord(baseListing);

    expect(record).toMatchObject({
      id: "sample-rye",
      cat: "Rye",
      silo: "bourbon",
      name: "Sample Rye",
      proofN: 99.5,
      proof: "99.5",
      price: "$12.50",
      priceL: "1.5 oz pour",
      recordStatus: "published",
      publicationStatus: "published",
      seanShort: "Ask for it neat.",
      reviewedAt: "2026-07-30",
    });
    expect(record.paths).toEqual({ lighter: [], similar: [], adventurous: [] });
    expect(record.dist).toMatchObject({ name: "Sample", place: "Pending", timeline: [] });
    expect(record.btb).toEqual({ stats: [], facts: [] });
    expect(record.commerce).toMatchObject({
      pourPriceUsd: 12.5,
      pourSizeOz: 1.5,
      source: "toast",
    });
  });
});

describe("listingToVaultRecord — venue overrides", () => {
  it("prefers VenueSpirit.overrides over the shared definition for sensory fields", () => {
    const record = listingToVaultRecord({
      ...baseListing,
      overrides: {
        body: 9,
        finish: 2,
        flavor: { Sweet: 8, Oak: 2, Spice: 1, Fruit: 9, Smoke: 0, Earth: 1, Herbal: 2 },
        topNotes: ["Venue note A", "Venue note B", "Venue note C"],
        pairings: ["Venue pairing"],
      },
    });

    expect(record.body).toBe(9);
    expect(record.finish).toBe(2);
    expect(record.flavor).toEqual({ Sweet: 8, Oak: 2, Spice: 1, Fruit: 9, Smoke: 0, Earth: 1, Herbal: 2 });
    expect(record.topNotes).toEqual(["Venue note A", "Venue note B", "Venue note C"]);
    expect(record.pairings).toEqual(["Venue pairing"]);
  });

  it("falls through to the definition for any field the override omits", () => {
    // Only pairings overridden; everything else inherits the shared definition.
    const record = listingToVaultRecord({ ...baseListing, overrides: { pairings: ["Only this"] } });

    expect(record.pairings).toEqual(["Only this"]);
    expect(record.body).toBe(6); // from definition
    expect(record.finish).toBe(7); // from definition
    expect(record.flavor).toEqual(baseListing.definition.flavor);
    expect(record.topNotes).toEqual(["Rye spice", "Dark fruit", "Oak"]); // from definition
  });

  it("uses the definition when overrides is null (unedited listing)", () => {
    const record = listingToVaultRecord({ ...baseListing, overrides: null });

    expect(record.body).toBe(6);
    expect(record.finish).toBe(7);
    expect(record.topNotes).toEqual(["Rye spice", "Dark fruit", "Oak"]);
    expect(record.flavor).toEqual(baseListing.definition.flavor);
  });

  it("preserves a 0-valued override (nullish-coalesce, not falsy)", () => {
    const record = listingToVaultRecord({ ...baseListing, overrides: { body: 0, finish: 0 } });

    expect(record.body).toBe(0);
    expect(record.finish).toBe(0);
  });
});

describe("buildVaultPayloadScript", () => {
  it("does not serialize internal fields or their values into the guest page", () => {
    const script = buildVaultPayloadScript([baseListing]);
    for (const field of ["toastItemGuid", "priceProvenance", "sourcingLimitations", "verificationStatus",
      "toast-guid", "Toast menu.", "Staff-only research note", "source-reviewed"]) {
      expect(script).not.toContain(field);
    }
    expect(script).toContain("window.SPIRIT_VAULT_HOSTED_PAYLOAD = true");
    expect(script).toContain("Sample Rye");
  });

  it("serializes records into the window data hook", () => {
    const script = buildVaultPayloadScript([baseListing]);

    expect(script).toContain("window.SPIRIT_VAULT_DATA");
    expect(script).toContain("sample-rye");
    expect(script).toContain("1.5 oz pour");
  });

  it("escapes values that could break out of the inline script tag", () => {
    const script = buildVaultPayloadScript([
      {
        ...baseListing,
        definition: {
          ...baseListing.definition,
          displayName: "</script><script>alert(1)</script>",
          why: "Line\u2028next & more",
        },
      },
    ]);

    expect(script).not.toContain("</script");
    expect(script).not.toContain("<script");
    expect(script).toContain("\\u003c/script\\u003e");
    expect(script).toContain("\\u0026");
    expect(script).toContain("\\u2028");
  });
});

describe("tasting note on the guest record", () => {
  const published = { nose: "Rye bread", palate: "Pepper", finish: "Dry", sources: ["https://example.com/review"] };

  it("carries the published note from the shared definition", () => {
    const rec = listingToVaultRecord({ ...baseListing, definition: { ...baseListing.definition, tasting: published } });
    expect(rec.tasting).toEqual(published);
  });

  it("prefers the venue override when Sean has rewritten it", () => {
    const rec = listingToVaultRecord({
      ...baseListing,
      overrides: { tasting: { nose: "Sean's nose", palate: "Sean's palate", finish: "Sean's finish" } },
      definition: { ...baseListing.definition, tasting: published },
    });
    expect(rec.tasting).toMatchObject({ nose: "Sean's nose", palate: "Sean's palate", finish: "Sean's finish" });
  });

  it("omits the block when there is no note", () => {
    expect(listingToVaultRecord(baseListing)).not.toHaveProperty("tasting");
    expect(tastingNote({ nose: " ", palate: "", finish: null })).toBeNull();
  });
});
