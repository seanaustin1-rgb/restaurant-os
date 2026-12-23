# Spirit Vault: second-import rules (design, Dec 23)

Claude designs, Codex builds, then a fresh Claude audit. Closes the CLAUDE.md follow-up
"Re-import rules for a second import". Sean runs every production import himself.

## Goal

A second run of `scripts/import-spirit-vault.ts` adds new bottles (first batch: WhistlePig
12 Old World Rye, the MGP and Barrell bottles) as **DRAFT**. It must not overwrite
anything admin or the Toast price sync owns on bottles already in the database.

## What the import already does (keep)

- Matching: `SpiritDefinition` by global `slug`. `VenueSpirit` by `(restaurantId, slug)`, or
  by `(restaurantId, spiritDefinitionId)` when that doesn't match. Pours match by Toast GUID.
- `updateVenueSpirit` never touches record/publication status or review metadata.
- Curated venue text (Why We Carry It, Sean's Notes, curator cue) is filled only when
  the field is empty or holds a static placeholder. It's one conditional write.
- `VenueSpirit.overrides` (admin dossier edits) is never touched.
- Definition editorial fields (`whyShort`, `why`, `history`, review fields) are never
  nulled.

## Gaps this design closes

1. **Pours on existing listings get overwritten.** `updatePour` rewrites
   `priceUsd`, `availability`, `isPrimary`, the provenance fields, and a GUID re-parent. Since
   Dec 22, prices come from the Vault↔Toast sync (#216) and admin. A re-import would
   put back stale prices from the data file.
2. **New listings take their status from the data file.** A new bottle marked
   PUBLISHED in the file would go live with no review.
3. **The old `--expect` counts the whole file.** On a second import the numbers that matter are
   how many get inserted and how many existing listings get touched.

## Rules

| Object | Not in DB (create) | Already in DB (update) |
|---|---|---|
| SpiritDefinition | all fields from file | objective facts only (proof, age, category, mash bill, flavor, production). Editorial fields stay fill-if-empty, as today |
| VenueSpirit | all fields, but `publicationStatus = DRAFT` and record status from file, **always** | slug/definition reconcile + fill-if-empty curated text (today's behavior). Nothing else |
| SpiritPour | create from file (price from the file's sheet value) | **skip entirely.** No price, availability, primary or GUID change. Linking and prices belong to `spirit-vault-toast-price-sync.ts` |
| SpiritPriceObservation | seed first observation for a new pour | skip |

- The forced DRAFT applies to every create, first import included. A bottle goes live
  only when someone flips Publication in admin.
- A bottle in the DB but missing from the file is left alone. No deletes, no unpublish.
- A GUID already owned by another listing makes the new pour **fail validation**
  (reported, not re-parented). Moving a Toast link is a price-sync `--relink` job.

## Dry run report (new lines)

```
NEW (will create as DRAFT)      3   whistlepig-12-old-world-rye, ...
EXISTING (curated fill only)   171  of which N fields would be filled
EXISTING (untouched)            ...
Pours skipped on existing        ...
```
Each NEW slug gets its own line, so Sean can see exactly what's being added.

## `--expect`

Replace `--expect` with a new, labeled flag: `--expect-changes=new:<N>,touched:<M>`
(listings created, plus existing listings that would get any write: definition facts or
curated fill). Apply refuses unless both match the dry run. The old `--expect` flag is
refused outright with a message giving the new form, so an old `N/0` confirmation can
never pass by coincidence.

## Idempotency

Run 1 creates N. Run 2 on the same file reports `NEW 0`, and existing touched = 0 unless
a field is still empty. It must not write a price, a status or a pour.

## Tests to add (`import-spirits.test.ts`, in-memory store)

- Create: a record marked PUBLISHED in the file is stored as DRAFT.
- Update: an existing listing with admin-set PUBLISHED or DRAFT keeps it.
- Update: an existing pour's `priceUsd` (set by sync) is unchanged after re-import.
- Update: an existing pour's GUID/primary is unchanged; no observation is added.
- New pour whose GUID belongs to another listing → validation failure, nothing written.
- A bottle missing from the file is not modified or unpublished.
- Second run on the same file: NEW 0, existing touched 0.
- `--expect-changes` new/touched mismatch refuses apply. Any `--expect` flag is refused with the hint, including `--expect=N/0` on an empty database.
- Curated text Sean wrote in admin is never overwritten (exists, keep green).

## Out of scope

Toast linking for the new bottles happens after import, with the price-sync tool
(`--apply-links`). Photos follow the staff-reviewed upload flow.
