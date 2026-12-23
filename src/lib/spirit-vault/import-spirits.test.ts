import { describe, it, expect } from "vitest";
import { Prisma, type SpiritLifecycleStatus } from "@prisma/client";
import { loadGuestRecords } from "./load-guest-records";
import type {
  SpiritDefinitionRow,
  VenueSpiritRow,
  SpiritPourRow,
} from "./transform";
import {
  planImport,
  definitionData,
  shouldFillCurated,
  parseExpectedImportChanges,
  executeImport,
  createPrismaSpiritStore,
  SPIRIT_IMPORT_TRANSACTION_MAX_WAIT_MS,
  SPIRIT_IMPORT_TRANSACTION_TIMEOUT_MS,
  type SpiritImportStore,
  type SpiritImportTxStore,
  type StoredDefinition,
  type StoredVenueSpirit,
  type StoredPour,
} from "./import-spirits";

// ── The real vault, planned once ──
const RECORDS = loadGuestRecords();
const PLAN = planImport(RECORDS);

describe("createPrismaSpiritStore", () => {
  it("uses a long interactive transaction timeout for remote demo imports", async () => {
    let receivedOptions: unknown;
    const prisma = {
      $transaction: async (fn: (tx: unknown) => Promise<unknown>, options: unknown) => {
        receivedOptions = options;
        return fn({});
      },
    };

    await createPrismaSpiritStore(prisma as never).runInTransaction(async () => undefined);

    expect(receivedOptions).toEqual({
      timeout: SPIRIT_IMPORT_TRANSACTION_TIMEOUT_MS,
      maxWait: SPIRIT_IMPORT_TRANSACTION_MAX_WAIT_MS,
      isolationLevel: "Serializable",
    });
  });
});

// ─────────────────── In-memory store (no DB needed) ───────────────────
//
// Mirrors the Prisma adapter's find/create/update semantics and the composite
// tenant scoping, so idempotency / isolation / rollback are provable in-process.

interface FakeDefinition extends Omit<StoredDefinition, "values"> {
  row: SpiritDefinitionRow;
}
interface FakeVenue extends Omit<StoredVenueSpirit, "whyWeCarry" | "seanShort" | "notes"> {
  spiritDefinitionId: string;
  row: VenueSpiritRow;
}
interface FakePour extends StoredPour {
  toastItemGuid: string | null;
  row: SpiritPourRow;
}
interface FakeObservation {
  restaurantId: string;
  offerId: string;
}

interface FakeDb {
  definitions: FakeDefinition[];
  venues: FakeVenue[];
  pours: FakePour[];
  observations: FakeObservation[];
}

function emptyDb(): FakeDb {
  return { definitions: [], venues: [], pours: [], observations: [] };
}

function cloneDb(db: FakeDb): FakeDb {
  return {
    definitions: db.definitions.map((d) => ({ ...d })),
    venues: db.venues.map((v) => ({ ...v })),
    pours: db.pours.map((p) => ({ ...p })),
    observations: db.observations.map((o) => ({ ...o })),
  };
}

interface FakeOptions {
  /** Throw once this many definitions have been created (to test rollback). */
  failAfterDefinitions?: number;
  /** Restaurant ids that exist. Omitted → every tenant is treated as existing. */
  existingRestaurants?: string[];
}

function createInMemoryStore(db: FakeDb, opts: FakeOptions = {}) {
  let seq = db.definitions.length + db.venues.length + db.pours.length;
  const id = (p: string) => `${p}_${++seq}`;

  const venueSnapshot = (v: FakeVenue) => ({ ...v, whyWeCarry: v.row.whyWeCarry, seanShort: v.row.seanShort, notes: v.row.notes });
  function txStore(state: FakeDb): SpiritImportTxStore {
    let createdDefs = 0;
    return {
      async restaurantExists(restaurantId) {
        return opts.existingRestaurants
          ? opts.existingRestaurants.includes(restaurantId)
          : true;
      },
      async findDefinitionBySlug(slug) {
        const d = state.definitions.find(d => d.slug === slug);
        return d ? { ...d, values: Object.fromEntries(Object.entries(definitionData(d.row)).map(([k, v]) => [k, v === Prisma.DbNull ? null : v])) } : null;
      },
      async createDefinition(row) {
        if (opts.failAfterDefinitions != null && createdDefs >= opts.failAfterDefinitions) {
          throw new Error("injected failure (createDefinition)");
        }
        createdDefs++;
        const rec: FakeDefinition = { id: id("def"), slug: row.slug, row: structuredClone(row) };
        state.definitions.push(rec);
        return { id: rec.id, slug: rec.slug, values: {} };
      },
      async updateDefinition(defId, row) {
        const d = state.definitions.find((x) => x.id === defId);
        if (!d) throw new Error("updateDefinition: not found");
        d.row = { ...d.row, ...Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v === Prisma.DbNull ? null : v])) };
      },

      async findVenueSpirit(restaurantId, slug) {
        const v = state.venues.find(v => v.restaurantId === restaurantId && v.slug === slug);
        return v ? venueSnapshot(v) : null;
      },
      async findVenueSpiritByDefinition(restaurantId, spiritDefinitionId) {
        const v = state.venues.find(
          (x) => x.restaurantId === restaurantId && x.spiritDefinitionId === spiritDefinitionId,
        );
        return v ? venueSnapshot(v) : null;
      },
      async createVenueSpirit(restaurantId, spiritDefinitionId, row) {
        const rec: FakeVenue = {
          id: id("venue"),
          restaurantId,
          slug: row.slug,
          spiritDefinitionId,
          row: structuredClone(row),
        };
        state.venues.push(rec);
        return venueSnapshot(rec);
      },
      async updateVenueSpirit(existing, spiritDefinitionId, row) {
        const v = state.venues.find((x) => x.id === existing.id);
        if (!v) throw new Error("updateVenueSpirit: not found");
        v.row = mergeVenueCurated(v.row, row); // preserve curated venue-authored content
        v.slug = row.slug; // reconcile slug to the incoming slug (definition-match)
        v.spiritDefinitionId = spiritDefinitionId; // correct the definition FK
      },

      async findOffer(restaurantId, toastItemGuid) {
        return state.pours.find(p => p.restaurantId === restaurantId && p.toastItemGuid === toastItemGuid) ?? null;
      },
      async createPour(restaurantId, venueSpiritId, row) {
        const rec: FakePour = {
          id: id("pour"),
          restaurantId,
          venueSpiritId,
          isPrimary: row.isPrimary,
          toastItemGuid: row.toastItemGuid,
          row: structuredClone(row),
        };
        state.pours.push(rec);
        return { id: rec.id, restaurantId, venueSpiritId, isPrimary: rec.isPrimary };
      },
      async createObservation(restaurantId, offerId) {
        state.observations.push({ restaurantId, offerId });
      },
    };
  }

  const store: SpiritImportStore = {
    async runInTransaction(fn) {
      const snapshot = cloneDb(db);
      try {
        return await fn(txStore(db));
      } catch (e) {
        // Restore the snapshot in place (rollback).
        db.definitions = snapshot.definitions;
        db.venues = snapshot.venues;
        db.pours = snapshot.pours;
        db.observations = snapshot.observations;
        throw e;
      }
    },
  };

  return store;
}

function mergeVenueCurated(existing: VenueSpiritRow, incoming: VenueSpiritRow): VenueSpiritRow {
  const next = { ...existing, slug: incoming.slug };
  for (const field of ["whyWeCarry", "seanShort", "notes"] as const) {
    if (shouldFillCurated(existing[field], incoming[field])) next[field] = incoming[field];
  }
  return next;
}

async function applyPlan(store: SpiritImportStore, plan: ReturnType<typeof planImport>, opts: { restaurantId: string; apply: true }) {
  const preview = await executeImport(store, plan, { restaurantId: opts.restaurantId });
  return executeImport(store, plan, { ...opts, expectedChanges: preview.changes });
}

const ECHO = "echo-reserve-restaurant-id";

// ──────────────────────────────── Tests ────────────────────────────────

describe("planImport — real 280 records", () => {
  it("plans 280 records, 264 published, all writable", () => {
    expect(PLAN.totals.records).toBe(280);
    expect(PLAN.totals.published).toBe(264);
    expect(PLAN.totals.writable).toBe(280);
  });

  it("has no validation failures or duplicate canonical keys", () => {
    expect(PLAN.validationFailures).toEqual([]);
    expect(PLAN.duplicateKeys).toEqual([]);
  });
});

describe("executeImport — dry-run projection", () => {
  it("previews would-insert counts against an empty DB and writes nothing", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db);
    const report = await executeImport(store, PLAN, { restaurantId: ECHO }); // apply omitted

    expect(report.dryRun).toBe(true);
    // Against an empty tenant every record would be inserted — NOT all-zero.
    expect(report.definitions).toEqual({ inserted: 280, updated: 0, skipped: 0 });
    expect(report.venueListings).toEqual({ inserted: 280, updated: 0, skipped: 0 });
    expect(report.offers).toEqual({ inserted: 280, updated: 0, skipped: 0 });
    expect(report.priceObservations).toEqual({ inserted: 276, skipped: 4 }); // 4 held drafts still have no menu price

    // …but nothing was actually written.
    expect(db.definitions).toHaveLength(0);
    expect(db.venues).toHaveLength(0);
    expect(db.pours).toHaveLength(0);
    expect(db.observations).toHaveLength(0);
  });

  it("previews no changes after a prior apply, still writing nothing", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db);
    await applyPlan(store, PLAN, { restaurantId: ECHO, apply: true });

    const before = {
      d: db.definitions.length,
      v: db.venues.length,
      p: db.pours.length,
      o: db.observations.length,
    };
    const dry = await executeImport(store, PLAN, { restaurantId: ECHO }); // dry-run

    expect(dry.dryRun).toBe(true);
    expect(dry.definitions).toMatchObject({ inserted: 0, updated: 0 });
    expect(dry.offers).toMatchObject({ inserted: 0, updated: 0 });
    expect(dry.priceObservations).toEqual({ inserted: 0, skipped: 280 });
    // No row counts changed by the projection.
    expect(db.definitions).toHaveLength(before.d);
    expect(db.venues).toHaveLength(before.v);
    expect(db.pours).toHaveLength(before.p);
    expect(db.observations).toHaveLength(before.o);
  });
});

describe("executeImport — apply then idempotent rerun", () => {
  it("first run inserts everything; second run performs no writes", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db);

    const first = await applyPlan(store, PLAN, { restaurantId: ECHO, apply: true });
    expect(first.dryRun).toBe(false);
    expect(first.definitions.inserted).toBe(280);
    expect(first.venueListings.inserted).toBe(280);
    expect(first.offers.inserted).toBe(280);
    // The 276 priced records each seed one observation; the 4 unpriced held drafts are skipped.
    expect(first.priceObservations.inserted).toBe(276);
    expect(first.priceObservations.skipped).toBe(4);

    expect(db.definitions).toHaveLength(280);
    expect(db.venues).toHaveLength(280);
    expect(db.pours).toHaveLength(280);
    expect(db.observations).toHaveLength(276);

    const second = await applyPlan(store, PLAN, { restaurantId: ECHO, apply: true });
    expect(second.changes).toEqual({ new: 0, touched: 0 });
    expect(second.definitions).toMatchObject({ inserted: 0, updated: 0 });
    expect(second.venueListings).toMatchObject({ inserted: 0, updated: 0 });
    expect(second.offers).toMatchObject({ inserted: 0, updated: 0 });
    // The first observation is never re-seeded.
    expect(second.priceObservations.inserted).toBe(0);
    expect(second.priceObservations.skipped).toBe(280);

    // No row growth on the rerun.
    expect(db.definitions).toHaveLength(280);
    expect(db.venues).toHaveLength(280);
    expect(db.pours).toHaveLength(280);
    expect(db.observations).toHaveLength(276);
  });
});

describe("executeImport — tenant isolation", () => {
  it("shares definitions but keeps venue listings and pours per-tenant", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db);

    await applyPlan(store, PLAN, { restaurantId: "tenant-a", apply: true });
    const secondTenant = await applyPlan(store, PLAN, { restaurantId: "tenant-b", apply: true });

    // Shared knowledge: tenant B reuses (updates) A's definitions, adds none.
    expect(secondTenant.definitions).toMatchObject({ inserted: 0, updated: 0 });
    expect(db.definitions).toHaveLength(280);

    // Tenant-scoped: B gets its own 280 listings + pours; A's stay intact.
    expect(secondTenant.venueListings.inserted).toBe(280);
    expect(secondTenant.offers.inserted).toBe(280);
    expect(db.venues.filter((v) => v.restaurantId === "tenant-a")).toHaveLength(280);
    expect(db.venues.filter((v) => v.restaurantId === "tenant-b")).toHaveLength(280);
    expect(db.pours.filter((p) => p.restaurantId === "tenant-a")).toHaveLength(280);
    expect(db.pours.filter((p) => p.restaurantId === "tenant-b")).toHaveLength(280);

    // Every pour belongs to a venue of the same tenant (composite-FK invariant).
    const venueTenant = new Map(db.venues.map((v) => [v.id, v.restaurantId]));
    for (const p of db.pours) {
      expect(venueTenant.get(p.venueSpiritId)).toBe(p.restaurantId);
    }
  });
});

// ── Small hand-built plans for edge cases planImport can't easily produce ──

function composedUnit(
  slug: string,
  guid: string | null,
): { slug: string; definition: SpiritDefinitionRow; venueSpirit: VenueSpiritRow; offers: SpiritPourRow[] } {
  return {
    slug,
    definition: { slug: `${slug}-def`, brand: "X", category: "Bourbon" } as unknown as SpiritDefinitionRow,
    venueSpirit: { slug, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" } as unknown as VenueSpiritRow,
    offers: [{ toastItemGuid: guid, priceUsd: 10, isPrimary: true } as unknown as SpiritPourRow],
  };
}

function singleUnitPlan(slug: string, guid: string | null) {
  return {
    writable: [composedUnit(slug, guid)],
    validationFailures: [],
    duplicateKeys: [],
    duplicateRecords: 0,
    totals: { records: 1, published: 1, writable: 1 },
  };
}

describe("executeImport — skipped counts distinct records", () => {
  it("counts one dropped duplicate record once, not per diagnostic", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db);
    // One dropped record that collided on definition slug AND venue slug AND guid.
    const plan = {
      writable: [],
      validationFailures: [],
      duplicateKeys: [
        { kind: "definitionSlug" as const, key: "d", slugs: ["a", "b"] },
        { kind: "venueSpiritSlug" as const, key: "b", slugs: ["a", "b"] },
        { kind: "toastItemGuid" as const, key: "g", slugs: ["a", "b"] },
      ],
      duplicateRecords: 1,
      totals: { records: 2, published: 2, writable: 1 },
    };
    const report = await executeImport(store, plan, { restaurantId: ECHO });
    // Three diagnostics, but exactly ONE skipped record.
    expect(report.definitions.skipped).toBe(1);
    expect(report.venueListings.skipped).toBe(1);
    expect(report.offers.skipped).toBe(1);
    expect(report.duplicateKeys).toHaveLength(3);
  });
});

describe("executeImport — corrects the listing's definition FK", () => {
  it("repoints an existing listing to the resolved definition", async () => {
    const db = emptyDb();
    db.definitions.push({ id: "def-old", slug: "old-slug", row: {} as SpiritDefinitionRow });
    db.definitions.push({ id: "def-new", slug: "fk-def", row: {} as SpiritDefinitionRow });
    // Listing exists but points at the WRONG (old) definition.
    db.venues.push({
      id: "venue-V",
      restaurantId: ECHO,
      slug: "fk",
      spiritDefinitionId: "def-old",
      row: {} as VenueSpiritRow,
    });

    const store = createInMemoryStore(db);
    // Unit slug "fk" → definition.slug "fk-def" (def-new).
    await applyPlan(store, singleUnitPlan("fk", "GUID-FK"), {
      restaurantId: ECHO,
      apply: true,
    });

    expect(db.venues.find((v) => v.id === "venue-V")!.spiritDefinitionId).toBe("def-new");
  });
});

describe("executeImport — tenant existence", () => {
  it("dry-run flags a missing tenant as not executable but still projects", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db, { existingRestaurants: [] }); // ECHO absent
    const report = await executeImport(store, singleUnitPlan("x", "g"), { restaurantId: ECHO });

    expect(report.dryRun).toBe(true);
    expect(report.tenantVerified).toBe(false);
    expect(report.definitions.inserted).toBe(1); // projection still computed
    expect(db.definitions).toHaveLength(0); // nothing written
  });

  it("dry-run marks an existing tenant verified", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db, { existingRestaurants: [ECHO] });
    const report = await executeImport(store, singleUnitPlan("x", "g"), { restaurantId: ECHO });
    expect(report.tenantVerified).toBe(true);
  });

  it("apply aborts (and writes nothing) when the tenant does not exist", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db, { existingRestaurants: [] });
    await expect(
      executeImport(store, singleUnitPlan("x", "g"), { restaurantId: ECHO, apply: true }),
    ).rejects.toThrow(/does not exist/);
    expect(db.definitions).toHaveLength(0);
  });
});

// ── Helpers for the dual-identity / orphan-guard / curated-preservation cases ──

function venueRow(slug: string, extra: Partial<VenueSpiritRow> = {}): VenueSpiritRow {
  return {
    slug,
    recordStatus: "PUBLISHED",
    publicationStatus: "PUBLISHED",
    whyWeCarry: null,
    seanShort: null,
    notes: null,
    overrides: null,
    reviewedAt: null,
    reviewedBy: null,
    ...extra,
  };
}

function unitWith(opts: {
  venueSlug: string;
  defSlug: string;
  guid?: string | null;
  whyWeCarry?: string | null;
  publicationStatus?: SpiritLifecycleStatus;
  priceUsd?: number | null;
}) {
  return {
    slug: opts.venueSlug,
    definition: {
      slug: opts.defSlug,
      brand: "X",
      category: "Bourbon",
    } as unknown as SpiritDefinitionRow,
    venueSpirit: venueRow(opts.venueSlug, {
      publicationStatus: opts.publicationStatus ?? "PUBLISHED",
      whyWeCarry: opts.whyWeCarry ?? null,
    }) as VenueSpiritRow,
    offers: [
      {
        toastItemGuid: opts.guid ?? null,
        priceUsd: opts.priceUsd === undefined ? 10 : opts.priceUsd,
        isPrimary: true,
      } as unknown as SpiritPourRow,
    ],
  };
}

function planOf(...units: ReturnType<typeof unitWith>[]) {
  return {
    writable: units,
    validationFailures: [],
    duplicateKeys: [],
    duplicateRecords: 0,
    totals: { records: units.length, published: units.length, writable: units.length },
  };
}

describe("executeImport — VenueSpirit dual-identity reconciliation", () => {
  it("reconciles a listing matched by spiritDefinitionId under a NEW slug (no second row, no uniqueness violation)", async () => {
    const db = emptyDb();
    // Shared definition already imported; the tenant's listing carries the OLD slug.
    db.definitions.push({ id: "def-1", slug: "shared-def", row: {} as SpiritDefinitionRow });
    db.venues.push({
      id: "venue-X",
      restaurantId: ECHO,
      slug: "old-slug",
      spiritDefinitionId: "def-1",
      row: venueRow("old-slug"),
    });

    const store = createInMemoryStore(db);
    // Re-import the SAME definition (slug "shared-def") but under a NEW venue slug.
    const report = await applyPlan(
      store,
      planOf(unitWith({ venueSlug: "new-slug", defSlug: "shared-def" })),
      { restaurantId: ECHO, apply: true },
    );

    // Exactly one listing — reconciled in place, not duplicated.
    expect(db.venues).toHaveLength(1);
    const v = db.venues[0];
    expect(v.id).toBe("venue-X"); // same row
    expect(v.slug).toBe("new-slug"); // slug reconciled to the incoming one
    expect(v.spiritDefinitionId).toBe("def-1");
    expect(report.venueListings).toMatchObject({ inserted: 0, updated: 1 });
    expect(report.conflicts).toEqual([]);
  });

  it("dry-run reports the definition-match/new-slug case as update, not insert, writing nothing", async () => {
    const db = emptyDb();
    db.definitions.push({ id: "def-1", slug: "shared-def", row: {} as SpiritDefinitionRow });
    db.venues.push({
      id: "venue-X",
      restaurantId: ECHO,
      slug: "old-slug",
      spiritDefinitionId: "def-1",
      row: venueRow("old-slug"),
    });

    const store = createInMemoryStore(db);
    const report = await executeImport(
      store,
      planOf(unitWith({ venueSlug: "new-slug", defSlug: "shared-def" })),
      { restaurantId: ECHO }, // dry-run
    );

    expect(report.dryRun).toBe(true);
    expect(report.venueListings).toMatchObject({ inserted: 0, updated: 1 });
    // Nothing written: still one row, still the OLD slug.
    expect(db.venues).toHaveLength(1);
    expect(db.venues[0].slug).toBe("old-slug");
  });

  it("records a conflict and skips when slug and definition resolve to DIFFERENT rows", async () => {
    const db = emptyDb();
    db.definitions.push({ id: "def-1", slug: "shared-def", row: {} as SpiritDefinitionRow });
    // Row A owns the incoming slug; row B owns the incoming definition. Distinct.
    db.venues.push({
      id: "venue-slug",
      restaurantId: ECHO,
      slug: "target-slug",
      spiritDefinitionId: "def-other",
      row: venueRow("target-slug"),
    });
    db.venues.push({
      id: "venue-def",
      restaurantId: ECHO,
      slug: "some-other-slug",
      spiritDefinitionId: "def-1",
      row: venueRow("some-other-slug"),
    });

    const store = createInMemoryStore(db);
    const report = await executeImport(
      store,
      planOf(unitWith({ venueSlug: "target-slug", defSlug: "shared-def" })),
      { restaurantId: ECHO },
    );

    expect(report.conflicts).toHaveLength(1);
    expect(report.conflicts[0]).toMatchObject({
      kind: "venue-identity-conflict",
      slugMatchId: "venue-slug",
      definitionMatchId: "venue-def",
    });
    // Neither existing row mutated, no new row, and the venue write is skipped.
    expect(db.venues).toHaveLength(2);
    expect(report.venueListings.skipped).toBeGreaterThanOrEqual(1);
  });
});

describe("executeImport — preserves curated venue fields on update", () => {
  it("keeps existing curated copy even when the source supplies replacement text", async () => {
    const db = emptyDb();
    db.definitions.push({ id: "def-1", slug: "cur-def", row: {} as SpiritDefinitionRow });
    db.venues.push({
      id: "venue-C",
      restaurantId: ECHO,
      slug: "cur",
      spiritDefinitionId: "def-1",
      row: venueRow("cur", { whyWeCarry: "Because Sean loves it" }),
    });

    const store = createInMemoryStore(db);
    await applyPlan(
      store,
      planOf(unitWith({ venueSlug: "cur", defSlug: "cur-def", whyWeCarry: "Source text" })),
      { restaurantId: ECHO, apply: true },
    );

    // The curated value survives a nonempty source replacement.
    expect(db.venues[0].row.whyWeCarry).toBe("Because Sean loves it");
  });
});

describe("executeImport — failure rolls the whole import back", () => {
  it("leaves the database empty when a write throws mid-transaction", async () => {
    const db = emptyDb();
    // Fail after 50 definitions are created — deep inside the batch.
    const store = createInMemoryStore(db, { failAfterDefinitions: 50 });

    await expect(
      applyPlan(store, PLAN, { restaurantId: ECHO, apply: true }),
    ).rejects.toThrow(/injected failure/);

    // Nothing persisted — the partial writes were rolled back.
    expect(db.definitions).toHaveLength(0);
    expect(db.venues).toHaveLength(0);
    expect(db.pours).toHaveLength(0);
    expect(db.observations).toHaveLength(0);
  });
});

describe("second-import rules", () => {
  it("creates new listings as draft even when the source is published", async () => {
    const db = emptyDb();
    const plan = singleUnitPlan("new", "new-guid");
    await applyPlan(createInMemoryStore(db), plan, { restaurantId: ECHO, apply: true });
    expect(db.venues[0].row).toMatchObject({ recordStatus: "PUBLISHED", publicationStatus: "DRAFT" });
    expect(db.observations).toHaveLength(1);
  });

  it.each(["PUBLISHED", "DRAFT"] as const)("preserves admin %s status, overrides, and review metadata", async status => {
    const db = emptyDb();
    const store = createInMemoryStore(db);
    const plan = singleUnitPlan("existing", "guided");
    await applyPlan(store, plan, { restaurantId: ECHO, apply: true });
    Object.assign(db.venues[0].row, { recordStatus: status, publicationStatus: status,
      reviewedBy: "admin", reviewedAt: "2026-12-20", overrides: { why: "admin" } });
    Object.assign(plan.writable[0].venueSpirit, { overrides: { why: "source" }, reviewedBy: "source", notes: "Fill me" });
    const run = await applyPlan(store, plan, { restaurantId: ECHO, apply: true });
    expect(run.changes).toEqual({ new: 0, touched: 1 });
    expect(run.curatedFields).toBe(1);
    expect(db.venues[0].row).toMatchObject({ recordStatus: status, publicationStatus: status, reviewedBy: "admin",
      reviewedAt: "2026-12-20", overrides: { why: "admin" }, notes: "Fill me" });
  });

  it("never changes existing prices, GUID, primary, availability, or observations; missing listings stay untouched", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db);
    await applyPlan(store, planOf(unitWith({ venueSlug: "a", defSlug: "a", guid: "a" }),
      unitWith({ venueSlug: "absent", defSlug: "absent", guid: "absent" })), { restaurantId: ECHO, apply: true });
    db.venues[1].row = { ...db.venues[1].row, publicationStatus: "PUBLISHED" };
    db.pours[0].row = { ...db.pours[0].row, priceUsd: 45, toastItemGuid: "sync", isPrimary: false, availability: "Out of stock" };
    db.pours[0].toastItemGuid = "sync";
    db.pours[0].isPrimary = false;
    db.observations = [];
    const before = structuredClone(db);
    const run = await applyPlan(store, planOf(unitWith({ venueSlug: "a", defSlug: "a", guid: "another", priceUsd: 4 })),
      { restaurantId: ECHO, apply: true });
    expect(run.existingPoursSkipped).toBe(1);
    expect(run.changes).toEqual({ new: 0, touched: 0 });
    expect(db).toEqual(before);
  });

  it("reports an owned Toast GUID as validation failure and refuses the entire apply before writes", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db);
    await applyPlan(store, singleUnitPlan("owner", "taken"), { restaurantId: ECHO, apply: true });
    const safe = unitWith({ venueSlug: "safe", defSlug: "safe", guid: "free" });
    const collision = unitWith({ venueSlug: "collision", defSlug: "collision", guid: "taken" });
    const plan = planOf(safe, collision);
    const before = structuredClone(db);
    const preview = await executeImport(store, plan, { restaurantId: ECHO });
    expect(preview.validationFailures).toMatchObject([{ slug: "collision", errors: [{ field: "toastItemGuid" }] }]);
    await expect(executeImport(store, plan, { restaurantId: ECHO, apply: true, expectedChanges: preview.changes }))
      .rejects.toThrow(/Toast GUID taken/);
    expect(db).toEqual(before);
  });

  it("updates objective facts and preserves existing shared editorial and review fields", async () => {
    const db = emptyDb();
    const store = createInMemoryStore(db);
    const plan = singleUnitPlan("facts", null);
    Object.assign(plan.writable[0].definition, { proofN: 90, whyShort: "Original", history: "Curated",
      knowledgeReviewedAt: "2026-12-20", knowledgeReviewedBy: "admin" });
    await applyPlan(store, plan, { restaurantId: ECHO, apply: true });
    Object.assign(plan.writable[0].definition, { proofN: 100, whyShort: "Wrong", history: null,
      knowledgeReviewedAt: null, knowledgeReviewedBy: null });
    const report = await applyPlan(store, plan, { restaurantId: ECHO, apply: true });
    expect(report.changes).toEqual({ new: 0, touched: 1 });
    expect(db.definitions[0].row).toMatchObject({ proofN: 100, whyShort: "Original", history: "Curated",
      knowledgeReviewedAt: "2026-12-20", knowledgeReviewedBy: "admin" });
  });

  it.each([undefined, { new: 0, touched: 0 }, { new: 1, touched: 1 }])("refuses missing or mismatched confirmation %j", async expectedChanges => {
    const db = emptyDb();
    await expect(executeImport(createInMemoryStore(db), singleUnitPlan("new", null),
      { restaurantId: ECHO, apply: true, expectedChanges })).rejects.toThrow("--expect-changes=new:1,touched:0");
    expect(db).toEqual(emptyDb());
  });

  it.each(["--expect", "--expect=1/0", "--expect=N/0", "--expect=0/0"])("refuses retired %s before it can authorize an empty database", flag => {
    expect(() => parseExpectedImportChanges([flag, "--apply", "--expect-changes=new:0,touched:0"]))
      .toThrow("Use --expect-changes=new:<N>,touched:<M>.");
  });

  it("stores whole years, so fractional ages in the file never read as changes", () => {
    const fractional = PLAN.writable.filter(u => [u.definition.minYears, u.definition.maxYears]
      .some(v => v != null && !Number.isInteger(v)));
    expect(fractional.length).toBeGreaterThan(0);
    for (const { definition } of fractional) {
      const { minYears, maxYears } = definitionData(definition);
      for (const v of [minYears, maxYears]) expect(v == null || Number.isInteger(v)).toBe(true);
    }
    const row = { ...fractional[0].definition, minYears: 0.17, maxYears: 6.5 };
    expect(definitionData(row)).toMatchObject({ minYears: 0, maxYears: 6 });
  });

  it("accepts only a single correctly labeled confirmation", () => {
    expect(parseExpectedImportChanges(["--expect-changes=new:3,touched:0"])).toEqual({ new: 3, touched: 0 });
    expect(() => parseExpectedImportChanges(["--expect-changes=new:1,touched:0", "--expect-changes=new:0,touched:0"])).toThrow();
  });
});
