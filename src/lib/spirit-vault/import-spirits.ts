// Spirit Vault import: pure file planning, database projection, then guarded writes.
import { isDeepStrictEqual } from "node:util";
import { Prisma, type PrismaClient } from "@prisma/client";
import { guestRecordToRows } from "./transform";
import type {
  GuestRecord,
  SpiritDefinitionRow,
  VenueSpiritRow,
  SpiritPourRow,
} from "./transform";
import {
  validatePublishableSpirit,
  type SpiritValidationError,
  FLAVOR_AXES,
} from "./validate";

// ─────────────────────────────── Plan types ───────────────────────────────

/** One record's fully-composed, validated write unit. */
export interface ComposedSpirit {
  slug: string;
  definition: SpiritDefinitionRow;
  venueSpirit: VenueSpiritRow;
  /** Exactly one primary offer per record (transform guarantees this). */
  offers: SpiritPourRow[];
}

/** A record that failed the publish/validation gate — never written. */
export interface ValidationFailure {
  slug: string;
  errors: SpiritValidationError[];
}

/** A canonical-key collision inside the batch (dropped from the writable set). */
export interface DuplicateKey {
  kind: "definitionSlug" | "venueSpiritSlug" | "toastItemGuid";
  key: string;
  slugs: string[];
}

/**
 * A conflict discovered against the LIVE database during execution (not within
 * the batch) that makes a unit — or one of its moves — unsafe to apply. Recorded
 * on the report so dry-run surfaces it; the offending write is skipped, never
 * forced through a constraint or allowed to orphan a published listing.
 */
export interface ImportConflict {
  kind: "venue-identity-conflict";
  /** The importing unit's slug. */
  slug: string;
  message: string;
  // venue-identity-conflict: the two DIFFERENT existing rows that each claim one
  // of this unit's unique identities (slug vs spiritDefinitionId).
  slugMatchId?: string;
  definitionMatchId?: string;
}

export interface ImportPlan {
  /** Records safe to write, de-duplicated by canonical key. */
  writable: ComposedSpirit[];
  validationFailures: ValidationFailure[];
  /** Diagnostics — one dropped record can emit several (slug + guid). */
  duplicateKeys: DuplicateKey[];
  /** Distinct records dropped for a duplicate key (≤ duplicateKeys.length). */
  duplicateRecords: number;
  totals: {
    records: number;
    published: number;
    writable: number;
  };
}

// ─────────────────────────── Pure planning stage ───────────────────────────

/**
 * Compose + validate every guest record. Pure: no DB, no clock, no env.
 * `restaurantId` is not needed here (it only decorates writes), so planning can
 * be asserted against the real 110 records with no tenant.
 */
export function planImport(records: GuestRecord[]): ImportPlan {
  const composed: ComposedSpirit[] = records.map((r) => {
    const rows = guestRecordToRows(r);
    return {
      slug: rows.definition.slug,
      definition: rows.definition,
      venueSpirit: rows.venueSpirit,
      offers: rows.offers,
    };
  });

  const published = composed.filter(
    (c) => c.venueSpirit.publicationStatus === "PUBLISHED",
  ).length;

  // ── Validate each composed unit through the shared publish gate ──
  const validationFailures: ValidationFailure[] = [];
  const validated: ComposedSpirit[] = [];
  for (const c of composed) {
    const errors = validatePublishableSpirit({
      definition: {
        slug: c.definition.slug,
        brand: c.definition.brand,
        category: c.definition.category,
        body: c.definition.body,
        finish: c.definition.finish,
        topNotes: c.definition.topNotes,
        whyShort: c.definition.whyShort,
        flavor: coerceFlavor(c.definition.flavor),
      },
      venueSpirit: {
        slug: c.venueSpirit.slug,
        recordStatus: c.venueSpirit.recordStatus,
        publicationStatus: c.venueSpirit.publicationStatus,
      },
      offers: c.offers.map((o) => ({
        pourSizeOz: o.pourSizeOz,
        priceUsd: o.priceUsd,
        isPrimary: o.isPrimary,
      })),
    });
    if (errors.length) validationFailures.push({ slug: c.slug, errors });
    else validated.push(c);
  }

  // ── Detect duplicate canonical keys within the (validated) batch ──
  // These would trip the DB's unique constraints mid-transaction, so drop the
  // later occurrence and report it rather than let the whole import roll back.
  const { writable, duplicateKeys, duplicateRecords } = dedupeByCanonicalKeys(validated);

  return {
    writable,
    validationFailures,
    duplicateKeys,
    duplicateRecords,
    totals: { records: records.length, published, writable: writable.length },
  };
}

/** validate.ts wants a `{ [axis]: number }` map; transform stores it as JSON. */
function coerceFlavor(flavor: unknown): Record<string, unknown> | null {
  if (flavor && typeof flavor === "object") return flavor as Record<string, unknown>;
  return null;
}

function dedupeByCanonicalKeys(units: ComposedSpirit[]): {
  writable: ComposedSpirit[];
  duplicateKeys: DuplicateKey[];
  duplicateRecords: number;
} {
  const duplicateKeys: DuplicateKey[] = [];
  const seenDefSlug = new Map<string, string>(); // slug → first owning slug
  const seenVenueSlug = new Map<string, string>();
  const seenGuid = new Map<string, string>();
  const writable: ComposedSpirit[] = [];
  let duplicateRecords = 0; // distinct dropped records (not diagnostic entries)

  for (const u of units) {
    let dup = false;

    const defSlug = u.definition.slug;
    if (seenDefSlug.has(defSlug)) {
      duplicateKeys.push({ kind: "definitionSlug", key: defSlug, slugs: [seenDefSlug.get(defSlug)!, u.slug] });
      dup = true;
    }

    const venueSlug = u.venueSpirit.slug;
    if (seenVenueSlug.has(venueSlug)) {
      duplicateKeys.push({ kind: "venueSpiritSlug", key: venueSlug, slugs: [seenVenueSlug.get(venueSlug)!, u.slug] });
      dup = true;
    }

    // toastItemGuid is unique per tenant (NULLs are distinct → ignore nulls).
    const guids = u.offers.map((o) => o.toastItemGuid).filter((g): g is string => !!g);
    for (const g of guids) {
      if (seenGuid.has(g)) {
        duplicateKeys.push({ kind: "toastItemGuid", key: g, slugs: [seenGuid.get(g)!, u.slug] });
        dup = true;
      }
    }

    if (dup) {
      duplicateRecords++; // one dropped record, however many keys it collided on
      continue;
    }

    seenDefSlug.set(defSlug, u.slug);
    seenVenueSlug.set(venueSlug, u.slug);
    for (const g of guids) seenGuid.set(g, u.slug);
    writable.push(u);
  }

  return { writable, duplicateKeys, duplicateRecords };
}

// ───────────────────────────── Persistence port ─────────────────────────────

/** Persisted rows the port hands back (only the fields the executor needs). */
export interface StoredDefinition {
  id: string;
  slug: string;
  values: Record<string, unknown>;
}
export interface StoredVenueSpirit {
  id: string;
  restaurantId: string;
  slug: string;
  spiritDefinitionId: string;
  whyWeCarry: string | null;
  seanShort: string | null;
  notes: string | null;
}
export interface StoredPour {
  id: string;
  restaurantId: string;
  venueSpiritId: string;
  isPrimary: boolean;
}

/**
 * The transaction-scoped write surface. Every method runs inside the single
 * import transaction. Kept intentionally small: find-then-write (not upsert) so
 * the executor can report insert-vs-update, and so the in-memory fake is trivial.
 */
export interface SpiritImportTxStore {
  /** Does the target tenant exist? Guards dry-run "executable" claims and apply. */
  restaurantExists(restaurantId: string): Promise<boolean>;

  findDefinitionBySlug(slug: string): Promise<StoredDefinition | null>;
  createDefinition(row: SpiritDefinitionRow): Promise<StoredDefinition>;
  updateDefinition(id: string, changes: DefinitionChanges): Promise<void>;

  findVenueSpirit(restaurantId: string, slug: string): Promise<StoredVenueSpirit | null>;
  /** A tenant listing has TWO unique identities: (restaurantId, slug) and
   *  (restaurantId, spiritDefinitionId). Look up by the definition identity so a
   *  slug change on the same definition reconciles the existing row instead of
   *  tripping @@unique([restaurantId, spiritDefinitionId]) on create. */
  findVenueSpiritByDefinition(
    restaurantId: string,
    spiritDefinitionId: string,
  ): Promise<StoredVenueSpirit | null>;
  createVenueSpirit(
    restaurantId: string,
    spiritDefinitionId: string,
    row: VenueSpiritRow,
  ): Promise<StoredVenueSpirit>;
  /** Also (re)sets spiritDefinitionId, so a listing pointing at the wrong shared
   *  definition is corrected to the resolved one — not left rendering stale. */
  updateVenueSpirit(
    existing: StoredVenueSpirit,
    spiritDefinitionId: string,
    row: VenueSpiritRow,
  ): Promise<void>;

  findOffer(restaurantId: string, toastItemGuid: string): Promise<StoredPour | null>;
  createPour(
    restaurantId: string,
    venueSpiritId: string,
    row: SpiritPourRow,
  ): Promise<StoredPour>;
  createObservation(
    restaurantId: string,
    offerId: string,
    row: SpiritPourRow,
  ): Promise<void>;
}

/** The top-level port: owns the transaction boundary. */
export interface SpiritImportStore {
  runInTransaction<T>(fn: (tx: SpiritImportTxStore) => Promise<T>): Promise<T>;
}

// ─────────────────────────────── Report types ───────────────────────────────

export interface UpsertCounts {
  inserted: number;
  updated: number;
  skipped: number;
}

export interface ImportReport {
  dryRun: boolean;
  restaurantId: string;
  /** Did the tenant exist in the DB? A dry-run projection is only "executable"
   *  when true; apply refuses when false. */
  tenantVerified: boolean;
  totals: ImportPlan["totals"];
  changes: ImportChanges;
  newSlugs: string[];
  curatedListings: number;
  curatedFields: number;
  untouchedListings: number;
  existingPoursSkipped: number;
  definitions: UpsertCounts;
  venueListings: UpsertCounts;
  offers: UpsertCounts;
  priceObservations: { inserted: number; skipped: number };
  validationFailures: ValidationFailure[];
  duplicateKeys: DuplicateKey[];
  /** Identity clashes discovered while projecting against the target database. */
  conflicts: ImportConflict[];
}

// ──────────────────────────── Execution stage ────────────────────────────

export interface ImportChanges { new: number; touched: number }

export function parseExpectedImportChanges(args: readonly string[]): ImportChanges | undefined {
  if (args.some(arg => arg === "--expect" || arg.startsWith("--expect=")))
    throw new Error("The old --expect flag is retired. Use --expect-changes=new:<N>,touched:<M>.");
  const flags = args.filter(arg => arg === "--expect-changes" || arg.startsWith("--expect-changes="));
  if (!flags.length) return undefined;
  const match = flags.length === 1 && flags[0].match(/^--expect-changes=new:(\d+),touched:(\d+)$/);
  if (!match || ![Number(match[1]), Number(match[2])].every(Number.isSafeInteger))
    throw new Error("Use --expect-changes=new:<N>,touched:<M>.");
  return { new: Number(match[1]), touched: Number(match[2]) };
}

export interface ExecuteOptions {
  restaurantId: string;
  apply?: boolean;
  expectedChanges?: ImportChanges;
}

const CURATED_VENUE = ["whyWeCarry", "seanShort", "notes"] as const;

export async function executeImport(store: SpiritImportStore, plan: ImportPlan, opts: ExecuteOptions): Promise<ImportReport> {
  const apply = opts.apply === true;
  const skipped = skippedCount(plan);
  const report: ImportReport = {
    dryRun: !apply, restaurantId: opts.restaurantId, tenantVerified: false,
    totals: plan.totals, changes: { new: 0, touched: 0 }, newSlugs: [],
    curatedListings: 0, curatedFields: 0, untouchedListings: 0, existingPoursSkipped: 0,
    definitions: { inserted: 0, updated: 0, skipped },
    venueListings: { inserted: 0, updated: 0, skipped },
    offers: { inserted: 0, updated: 0, skipped },
    priceObservations: { inserted: 0, skipped: 0 },
    validationFailures: [...plan.validationFailures], duplicateKeys: plan.duplicateKeys, conflicts: [],
  };

  await store.runInTransaction(async tx => {
    report.tenantVerified = await tx.restaurantExists(opts.restaurantId);
    if (apply && !report.tenantVerified) throw new Error(`restaurant ${opts.restaurantId} does not exist in this database`);
    const writes: (() => Promise<void>)[] = [];
    for (const unit of plan.writable) {
      const def = await tx.findDefinitionBySlug(unit.definition.slug);
      const bySlug = await tx.findVenueSpirit(opts.restaurantId, unit.venueSpirit.slug);
      const byDef = def && await tx.findVenueSpiritByDefinition(opts.restaurantId, def.id);
      const existing = bySlug ?? byDef;
      const primary = unit.offers[0];
      const guid = primary.toastItemGuid;
      const owner = !existing && guid ? await tx.findOffer(opts.restaurantId, guid) : null;

      if (bySlug && byDef && bySlug.id !== byDef.id) {
        report.conflicts.push({ kind: "venue-identity-conflict", slug: unit.slug,
          message: "Slug and definition resolve to different existing listings.",
          slugMatchId: bySlug.id, definitionMatchId: byDef.id });
      } else if (owner) {
        report.validationFailures.push({ slug: unit.slug, errors: [{
          field: "toastItemGuid", message: `Toast GUID ${guid} already belongs to another listing. Use price-sync to relink.`,
        }] });
      }
      if (owner || (bySlug && byDef && bySlug.id !== byDef.id)) {
        report.definitions.skipped++;
        report.venueListings.skipped++;
        report.offers.skipped++;
        report.priceObservations.skipped++;
        continue;
      }

      const definitionPatch = def && definitionChanges(def.values, unit.definition);
      const defChanged = !def || Object.keys(definitionPatch ?? {}).length > 0;
      const fields = existing ? CURATED_VENUE.filter(field => shouldFillCurated(existing[field], unit.venueSpirit[field])) : [];
      const listingChanged = !!existing && (!def || existing.spiritDefinitionId !== def.id ||
        existing.slug !== unit.venueSpirit.slug || fields.length > 0);
      if (defChanged) report.definitions[def ? "updated" : "inserted"]++;
      else report.definitions.skipped++;

      if (existing) {
        if (defChanged || listingChanged) report.changes.touched++;
        else report.untouchedListings++;
        if (fields.length) { report.curatedListings++; report.curatedFields += fields.length; }
        report.venueListings[listingChanged ? "updated" : "skipped"]++;
        report.existingPoursSkipped += unit.offers.length;
        report.offers.skipped += unit.offers.length;
        report.priceObservations.skipped++;
      } else {
        report.changes.new++;
        report.newSlugs.push(unit.venueSpirit.slug);
        report.venueListings.inserted++;
        report.offers.inserted++;
        report.priceObservations[primary.priceUsd == null ? "skipped" : "inserted"]++;
      }
      if (!existing || defChanged || listingChanged) writes.push(async () => {
        const definitionId = def?.id ?? (await tx.createDefinition(unit.definition)).id;
        if (def && defChanged) await tx.updateDefinition(def.id, definitionPatch!);
        if (existing) {
          if (listingChanged) await tx.updateVenueSpirit(existing, definitionId, unit.venueSpirit);
          return;
        }
        const venue = await tx.createVenueSpirit(opts.restaurantId, definitionId, {
          ...unit.venueSpirit, publicationStatus: "DRAFT",
        });
        const offer = await tx.createPour(opts.restaurantId, venue.id, primary);
        if (primary.priceUsd != null) await tx.createObservation(opts.restaurantId, offer.id, primary);
      });
    }
    if (!apply) return;
    if (report.validationFailures.length || report.duplicateKeys.length || report.conflicts.length) {
      throw new Error(`Import validation failed: ${[
        ...report.validationFailures.map(f => f.slug + ": " + f.errors.map(e => e.message).join("; ")),
        ...report.duplicateKeys.map(d => d.kind + ": " + d.key),
        ...report.conflicts.map(c => c.slug + ": " + c.message),
      ].join(" | ")}`);
    }
    const { new: created, touched } = report.changes;
    if (opts.expectedChanges?.new !== created || opts.expectedChanges?.touched !== touched)
      throw new Error(`Import change counts do not match confirmation. Reviewed dry-run flag must be --expect-changes=new:${created},touched:${touched}.`);
    for (const write of writes) await write();
  });
  return report;
}

function skippedCount(plan: ImportPlan): number {
  // A dropped duplicate is ONE skipped record even though it can emit several
  // duplicateKeys diagnostics (definition slug + venue slug + Toast GUID).
  return plan.validationFailures.length + plan.duplicateRecords;
}

// ───────────────────────── Prisma store adapter ─────────────────────────

/** A Prisma client or an interactive-transaction client. */
type PrismaLike = PrismaClient | Prisma.TransactionClient;

/**
 * Build the real store backed by Prisma. `runInTransaction` opens one
 * interactive transaction (generous timeout — ~110 records × a few queries) and
 * binds every op to the tx client, so a throw anywhere rolls the batch back.
 */
export const SPIRIT_IMPORT_TRANSACTION_TIMEOUT_MS = 600_000;
export const SPIRIT_IMPORT_TRANSACTION_MAX_WAIT_MS = 60_000;

export function createPrismaSpiritStore(prisma: PrismaClient): SpiritImportStore {
  return {
    async runInTransaction(fn) {
      return prisma.$transaction((tx) => fn(prismaTxStore(tx)), {
        timeout: SPIRIT_IMPORT_TRANSACTION_TIMEOUT_MS,
        maxWait: SPIRIT_IMPORT_TRANSACTION_MAX_WAIT_MS,
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    },
  };
}

const venueIdentity = {
  id: true, restaurantId: true, slug: true, spiritDefinitionId: true,
  whyWeCarry: true, seanShort: true, notes: true,
} as const;

function prismaTxStore(db: PrismaLike): SpiritImportTxStore {
  return {
    async restaurantExists(restaurantId) {
      const found = await db.restaurant.findUnique({
        where: { id: restaurantId },
        select: { id: true },
      });
      return found != null;
    },
    async findDefinitionBySlug(slug) {
      const row = await db.spiritDefinition.findUnique({ where: { slug } });
      return row ? { id: row.id, slug: row.slug, values: row } : null;
    },
    async createDefinition(row) {
      const created = await db.spiritDefinition.create({ data: definitionData(row) });
      return { id: created.id, slug: created.slug, values: created };
    },
    async updateDefinition(id, changes) {
      await db.spiritDefinition.update({ where: { id }, data: changes });
    },

    async findVenueSpirit(restaurantId, slug) {
      return db.venueSpirit.findUnique({
        where: { restaurantId_slug: { restaurantId, slug } },
        select: venueIdentity,
      });
    },
    async findVenueSpiritByDefinition(restaurantId, spiritDefinitionId) {
      return db.venueSpirit.findUnique({
        where: { restaurantId_spiritDefinitionId: { restaurantId, spiritDefinitionId } },
        select: venueIdentity,
      });
    },
    async createVenueSpirit(restaurantId, spiritDefinitionId, row) {
      return db.venueSpirit.create({
        data: { restaurantId, spiritDefinitionId, ...venueSpiritData(row) },
        select: venueIdentity,
      });
    },
    async updateVenueSpirit(existing, spiritDefinitionId, row) {
      const where = { id: existing.id, restaurantId: existing.restaurantId };
      if (existing.spiritDefinitionId !== spiritDefinitionId || existing.slug !== row.slug) {
        await db.venueSpirit.update({ where, data: { spiritDefinitionId, slug: row.slug } });
      }
      for (const field of CURATED_VENUE) {
        const value = row[field];
        if (!shouldFillCurated(existing[field], value)) continue;
        await db.venueSpirit.updateMany({
          where: { ...where, OR: [{ [field]: null }, { [field]: "" },
            ...STATIC_PLACEHOLDERS.map(placeholder => ({ [field]: placeholder }))] },
          data: { [field]: value },
        });
      }
    },

    async findOffer(restaurantId, toastItemGuid) {
      return db.spiritPour.findUnique({
        where: { restaurantId_toastItemGuid: { restaurantId, toastItemGuid } },
        select: { id: true, restaurantId: true, venueSpiritId: true, isPrimary: true },
      });
    },
    async createPour(restaurantId, venueSpiritId, row) {
      return db.spiritPour.create({
        data: { restaurantId, venueSpiritId, ...pourData(row) },
        select: { id: true, restaurantId: true, venueSpiritId: true, isPrimary: true },
      });
    },
    async createObservation(restaurantId, offerId, row) {
      await db.spiritPriceObservation.create({
        data: {
          restaurantId,
          offerId,
          priceUsd: row.priceUsd as number,
          pourSizeOz: row.pourSizeOz,
          source: row.commerceSource,
          provenance: row.priceProvenance,
          effectiveAt: parseDateTime(row.syncedAt),
        },
      });
    },
  };
}

// ── Row → Prisma data mappers (the only place Prisma-specific coercion lives) ──

/** Nullable Json column: JS null must become Prisma.DbNull (SQL NULL). */
function json(v: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return v == null ? Prisma.DbNull : (v as Prisma.InputJsonValue);
}

/** Exact placeholder strings the old static data wrote into curated fields. */
const STATIC_PLACEHOLDERS = ["Pending Sean review.", "Pending", "Pending."];

/** A curated string worth keeping — present and not blank. */
export function shouldFillCurated(existing: unknown, incoming: unknown): boolean {
  return (existing == null || existing === "" ||
    (typeof existing === "string" && STATIC_PLACEHOLDERS.includes(existing))) &&
    (typeof incoming === "string" ? incoming.trim() !== "" && !STATIC_PLACEHOLDERS.includes(incoming) : incoming != null);
}

type DefinitionChanges = Prisma.SpiritDefinitionUncheckedUpdateInput;

const OBJECTIVE_FIELDS = [
  "brand", "expression", "displayName", "subcategory", "category", "silo", "country",
  "region", "city", "distilleryName", "producerName", "style", "proofN", "proofDisplay",
  "ageText", "minYears", "maxYears", "ageSourceUrl", "agePending", "unaged",
  "body", "finish", "flavor", "production", "productionStructured", "prodTags",
] as const;
const DEFINITION_EDITORIAL = ["whyShort", "why", "history", "knowledgeReviewedAt", "knowledgeReviewedBy"] as const;

export function definitionChanges(existing: Record<string, unknown>, row: SpiritDefinitionRow): DefinitionChanges {
  const incoming = definitionData(row);
  const changes: Record<string, unknown> = {};
  for (const field of OBJECTIVE_FIELDS) {
    const value = incoming[field];
    if (value === undefined) continue;
    const before = field === "proofN" && existing[field] instanceof Prisma.Decimal
      ? Number(existing[field]) : existing[field];
    const after = value === Prisma.DbNull ? null : value;
    if (!isDeepStrictEqual(before, after)) changes[field] = value;
  }
  for (const field of DEFINITION_EDITORIAL) {
    if (shouldFillCurated(existing[field], incoming[field])) changes[field] = incoming[field];
  }
  return changes as DefinitionChanges;
}

/** ISO "YYYY-MM-DD" (@db.Date) → Date, or null. */
function parseDate(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v.length <= 10 ? `${v}T00:00:00Z` : v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseDateTime(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function wholeYears(v: number | null): number | null {
  return v == null ? null : Math.trunc(v);
}

export function definitionData(row: SpiritDefinitionRow): Prisma.SpiritDefinitionUncheckedCreateInput {
  return {
    slug: row.slug,
    schemaVersion: row.schemaVersion,
    verificationStatus: row.verificationStatus,
    brand: row.brand,
    expression: row.expression,
    displayName: row.displayName,
    subcategory: row.subcategory,
    category: row.category,
    silo: row.silo,
    country: row.country,
    region: row.region,
    city: row.city,
    distilleryName: row.distilleryName,
    producerName: row.producerName,
    style: row.style,
    proofN: row.proofN,
    proofDisplay: row.proofDisplay,
    ageText: row.ageText,
    // Int columns: match what the database stores, or 6.5 reads as changed every run.
    minYears: wholeYears(row.minYears),
    maxYears: wholeYears(row.maxYears),
    ageSourceUrl: row.ageSourceUrl,
    agePending: row.agePending,
    unaged: row.unaged,
    // NOT NULL columns (DB default 5): coerce a null through to the default.
    body: row.body ?? 5,
    finish: row.finish ?? 5,
    flavor: json(row.flavor),
    topNotes: row.topNotes,
    whyShort: row.whyShort,
    why: row.why,
    production: json(row.production),
    productionStructured: json(row.productionStructured),
    prodTags: row.prodTags,
    pairings: json(row.pairings),
    timeline: json(row.timeline),
    statTiles: json(row.statTiles),
    facts: json(row.facts),
    history: row.history,
    coordinatesText: row.coordinatesText,
    press: json(row.press),
    tasting: json(row.tasting),
    paths: json(row.paths),
    sources: json(row.sources),
    sourcingLimitations: row.sourcingLimitations,
    knowledgeReviewedAt: parseDate(row.knowledgeReviewedAt),
    knowledgeReviewedBy: row.knowledgeReviewedBy,
  };
}

function venueSpiritData(row: VenueSpiritRow) {
  return {
    slug: row.slug,
    recordStatus: row.recordStatus,
    publicationStatus: row.publicationStatus,
    whyWeCarry: row.whyWeCarry,
    seanShort: row.seanShort,
    notes: row.notes,
    overrides: json(row.overrides),
    reviewedAt: parseDate(row.reviewedAt),
    reviewedBy: row.reviewedBy,
  };
}

function pourData(row: SpiritPourRow) {
  return {
    toastItemGuid: row.toastItemGuid,
    pourSizeOz: row.pourSizeOz,
    pourLabel: row.pourLabel,
    priceUsd: row.priceUsd,
    availability: row.availability,
    isPrimary: row.isPrimary,
    priceIsTemporary: row.priceIsTemporary,
    priceProvenance: row.priceProvenance,
    commerceSource: row.commerceSource,
    syncedAt: parseDateTime(row.syncedAt),
  };
}

// Re-export so the CLI has one import site.
export { FLAVOR_AXES };
