import { beforeEach, describe, expect, it, vi } from "vitest";

// Shared mock fns (hoisted so the vi.mock factories below can close over them).
const h = vi.hoisted(() => ({
  authMock: vi.fn(),
  roleFindFirst: vi.fn(),
  venueFindFirst: vi.fn(),
  venueUpdate: vi.fn(),
  defUpdate: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: h.authMock }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/access/roles", () => ({ OPERATOR_ROLES: ["OWNER"] }));
// Isolate the write-target assertion from the publish gate.
vi.mock("@/lib/spirit-vault/validate", () => ({ validatePublishableSpirit: () => [] }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    userRestaurantRole: { findFirst: h.roleFindFirst },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        venueSpirit: { findFirst: h.venueFindFirst, update: h.venueUpdate },
        spiritDefinition: { update: h.defUpdate },
      }),
  },
}));

import { updateSpirit, saveSpirit, type SpiritEditInput } from "./actions";
import { tastingOverride } from "@/lib/spirit-vault/tasting";

const baseInput: SpiritEditInput = {
  id: "venue_1",
  whyWeCarry: null,
  seanShort: null,
  notes: null,
  body: 9,
  finish: 2,
  flavor: { Sweet: 8, Oak: 2, Spice: 1, Fruit: 9, Smoke: 0, Earth: 1, Herbal: 2 },
  topNotes: ["Note A", "Note B", "Note C"],
  pairings: ["Dark chocolate"],
  recordStatus: "DRAFT",
  publicationStatus: "DRAFT",
};

beforeEach(() => {
  vi.clearAllMocks();
  h.authMock.mockResolvedValue({ userId: "user_1" });
  h.roleFindFirst.mockResolvedValue({ restaurantId: "rest_1" });
  h.venueFindFirst.mockResolvedValue({
    id: "venue_1",
    restaurantId: "rest_1",
    spiritDefinitionId: "def_1",
    slug: "sample-rye",
    recordStatus: "DRAFT",
    publicationStatus: "DRAFT",
    definition: { id: "def_1", slug: "sample-rye", brand: "Sample", category: "Rye", body: 5, finish: 5, flavor: {}, topNotes: [] },
    offers: [{ isPrimary: true, pourSizeOz: 1.5, priceUsd: 12 }],
  });
});

describe("updateSpirit — sensory edits are venue-local overrides", () => {
  it("writes body/finish/flavor/topNotes/pairings to VenueSpirit.overrides", async () => {
    await updateSpirit(baseInput);

    expect(h.venueUpdate).toHaveBeenCalledTimes(1);
    const arg = h.venueUpdate.mock.calls[0][0] as { where: unknown; data: Record<string, unknown> };
    expect(arg.where).toEqual({ id: "venue_1" });
    expect(arg.data.overrides).toEqual({
      body: 9,
      finish: 2,
      flavor: { Sweet: 8, Oak: 2, Spice: 1, Fruit: 9, Smoke: 0, Earth: 1, Herbal: 2 },
      topNotes: ["Note A", "Note B", "Note C"],
      pairings: ["Dark chocolate"],
    });
  });

  it("never mutates the shared SpiritDefinition", async () => {
    await updateSpirit(baseInput);
    expect(h.defUpdate).not.toHaveBeenCalled();
  });

  it("still persists venue voice + status (trimmed) on the VenueSpirit row", async () => {
    await updateSpirit({
      ...baseInput,
      whyWeCarry: "  Because Sean loves it  ",
      recordStatus: "REVIEWED",
      publicationStatus: "DRAFT",
    });

    const arg = h.venueUpdate.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(arg.data.whyWeCarry).toBe("Because Sean loves it");
    expect(arg.data.recordStatus).toBe("REVIEWED");
    expect(arg.data.reviewedAt).toBeInstanceOf(Date);
  });

  it("blocks publishing higher than the record status", async () => {
    await expect(
      updateSpirit({ ...baseInput, recordStatus: "DRAFT", publicationStatus: "PUBLISHED" }),
    ).rejects.toThrow(/publication/i);
    expect(h.venueUpdate).not.toHaveBeenCalled();
  });
});

describe("tasting note — venue override only when Sean changes it", () => {
  it("stores nothing when the form tasting is blank", async () => {
    await updateSpirit({ ...baseInput, tasting: { nose: "  ", palate: null, finish: "" } });
    const arg = h.venueUpdate.mock.calls[0][0] as { data: { overrides: Record<string, unknown> } };
    expect(arg.data.overrides).not.toHaveProperty("tasting");
  });

  it("stores Sean's rewrite on VenueSpirit.overrides, never the definition", async () => {
    await updateSpirit({ ...baseInput, tasting: { nose: "Campfire and cherry", palate: "Rye bread", finish: "Long" } });
    const arg = h.venueUpdate.mock.calls[0][0] as { data: { overrides: Record<string, unknown> } };
    expect(arg.data.overrides.tasting).toEqual({ nose: "Campfire and cherry", palate: "Rye bread", finish: "Long" });
    expect(h.defUpdate).not.toHaveBeenCalled();
  });
});

describe("tastingOverride", () => {
  const published = { nose: "Caramel", palate: "Spice", finish: "Long", sources: ["https://x"] };
  it("returns null when unchanged from the published note", () => {
    expect(tastingOverride({ nose: "Caramel", palate: "Spice", finish: "Long" }, published)).toBeNull();
  });
  it("returns the edit when any field differs", () => {
    expect(tastingOverride({ nose: "Caramel", palate: "Spice", finish: "Short" }, published)).toEqual({
      nose: "Caramel", palate: "Spice", finish: "Short",
    });
  });
});

it("saves published tasting edits while inheriting existing structured pairing data", async () => {
  const listing = await h.venueFindFirst();
  listing.definition.pairings = [["cheese", "Aged cheddar", "Rich and nutty"]];
  h.venueFindFirst.mockResolvedValue(listing);
  await expect(saveSpirit({ ...baseInput, pairings: [], recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED",
    tasting: { nose: "Honey", palate: "Caramel", finish: "Oak" } })).resolves.toEqual({});
  expect(h.venueUpdate.mock.calls[0][0].data.overrides.tasting.nose).toBe("Honey");
  expect(h.defUpdate).not.toHaveBeenCalled();
});
it("returns actionable validation errors and hides unexpected database details", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await saveSpirit({ ...baseInput, topNotes: [] })).toEqual({ error: "Top notes must have exactly 3 entries" });
  h.venueFindFirst.mockRejectedValueOnce(new Error("Database password private"));
  expect(await saveSpirit(baseInput)).toEqual({ error: "Could not save this bottle. Please try again." });
  expect(h.venueUpdate).not.toHaveBeenCalled(); log.mockRestore();
});
