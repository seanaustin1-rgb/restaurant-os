# Echo Phase 0 — catalog reconciliation (Claude, 2026-12-13)

Read-only comparison for the Phase 0 handoff (PR #196, `docs/spirit-vault/ECHO-PHASE-0.md`). No data, engine, site or import changes.
The full row-by-row shelf → Vault ID map is in [`echo-shelf-id-map.csv`](echo-shelf-id-map.csv).

## Sources compared

| Source | How it was read | Result |
|---|---|---|
| Static Vault (stonegrilleandtaphouse.com/echos-reserve/vault/) | Live file downloaded | Byte-identical to a build of `main` (265 published). |
| OutFront published listings | Guest payload, read with staff access through Sean's browser session | Same 265 IDs, prices and proofs as repo data (hash-identical). |
| Repo data (`spirit-vault-data.js`) | Loaded directly | 273 records, 265 published, 8 held. |
| Echo shelf (`/spirits.json`, schema v1.4, 2026-12-12) | Live file downloaded | 281 rows. Only 38 carry a `spiritVault.id`; the rest were matched by alias and reviewed. |
| Toast prices | **Not directly accessible.** Used Sean's `Liquor Pricing.xlsx` → "Toast Worklist" (Toast pulled 12/11, ticks as of 12/12). | See §2. Needs Sean's confirmation. |

**Shelf ↔ Vault result:** 12 shelf rows are flavored/dessert whiskeys, which the Vault excludes by rule. 266 rows map one-to-one to a Vault ID: 262 published records plus 4 held drafts (Diplomático Extra Añejo, Maison Peyrat Moko, Spatola Sweet, Mash Bill Kentucky Straight). Three rows and three published records need a decision (§1).

## 1. Identity decisions (Sean)

| Shelf row | Vault ID(s) | Discrepancy | Proposed fix |
|---|---|---|---|
| WhistlePig 100 Proof | `whistlepig-10-year-rye`, `whistlepig-snout-to-tail-10-year-bourbon` | The shelf also lists "WhistlePig 10 Yr" (100 proof, linked to the 10-year rye). The Snout-to-Tail bourbon (88 proof) has no shelf row. | Is "WhistlePig 100 Proof" a second line for the 10-year rye (drop it) or the Snout-to-Tail bourbon (fix name and proof)? |
| Middle West Double Cask Sherry Cask 6 Yr · Middle West Double Cask Oloroso Wheat 5 Yr | `middle-west-2xbbl-wheated-sherry-cask`, `middle-west-2xbbl-bourbon-solera` | Two shelf rows, two Vault records, and the Toast worklist says "DELETE this BOURBON button" for 2x Wheated Sherry Cask. Names don't line up. | Which bottles are on the shelf? Then map one row to each, or retire the extra record. |
| Chicken Cock 5 Yr · Chicken Cock Small Batch 5 Yr | `chicken-cock-5-year` (90), `chicken-cock-small-batch-bourbon` (100) | Two 5-year rows. Toast: Chicken Cock Small Batch is $15.25 now, $13.25 should be; Vault shows $16.50. | Confirm both bottles exist; if one, drop a row and set one price. |

## 2. Prices — Vault vs Toast (blocks house flights)

All three Vault copies carry the 12/11 printed-menu prices. The 12/12 Toast worklist shows two gaps. I can't read Toast directly, so Sean (or Toast access) has to settle which number is right before flights go live; flight prices are computed from the Vault pour price.

**a) Toast not yet updated (☐ on the worklist), Vault already shows the new price** — about 60 buttons, including Hendrick's ($10.75 in Toast → $9.25), Casamigos Añejo ($14 → $10.75), Herradura Añejo ($14.25 → $12.50), Macallan 12 ($20 → $16), Planteray 3 Stars ($6 → $8). Guests would see a price Toast doesn't charge until these are set.

**b) Toast updated (✓) to a price the Vault doesn't show** — strong name matches only:

| Vault ID | Vault | Toast (✓) |
|---|---|---|
| `angels-envy-port-finish-bourbon` | $13.50 | $11.50 |
| `bookers-bourbon` | $25.00 | $23.75 |
| `penelope-project-x-oloroso` | $17.75 | $14.75 |
| `penelope-valencia` | $19.00 | $15.50 |
| `ironclad-honey-cask` | $17.00 | $14.25 |
| `knob-creek-single-barrel-9-year` | $16.50 | $14.00 |
| `heaven-hill-bottled-in-bond` | $13.50 | $11.50 |
| `new-riff-single-barrel-bourbon` | $13.50 | $11.50 |
| `whistlepig-piggyback-6-year-rye` | $13.50 | $9.50 |
| `chicken-cock-double-oak-bourbon` | $16.50 | $18.00 |
| `wild-turkey-101` | $6.00 | $8.25 |
| `middle-west-wheated-bourbon` | $12.00 | $11.50 |
| `ironclad-monitor-blend` | $12.25 | $11.75 |
| `old-forester-1897-bottled-in-bond` | $11.75 | $11.50 |
| `jeffersons-small-batch-bourbon` | $14.50 | $14.25 |

Some higher Vault numbers may be intentional allocated-bottle holds. **Decision:** confirm today's Toast price list (an export from Toast is enough), then Vault prices get corrected in admin to match.

## 3. Launch checks

- **Planteray as house rum:** Toast lists "Planteray, 3-Star" as a $1.50 upcharge in the rum group, and the worklist moves it $6 → $8 (not yet done). "Well Rum" is a separate rail button. Vault: `planteray-3-stars`, $8.00. **Decision:** is Planteray 3 Stars the house (well) rum? If yes, it falls under the rail exception, not the $8 floor, and its price needs setting.
- **Michter's:** distinct and correct in the Vault. `michters-us1-single-barrel-rye` (Rye, 84.8, $10.75) ≠ `michters-us1-american` (American Whiskey, 83.4, $10.75) ≠ `michters-us1-sour-mash` (American Whiskey, 86). Toast still has the Single Barrel Rye button in the wrong group ("→ WHISKEY" on the worklist).
- **Pour size:** every Vault price is a 1.5 oz pour; flights price 1 oz components from it.

### Proposed house flights (4 × 1 oz; totals at current Vault prices, pending §2)

| Flight | Pours (Vault ID) | Total |
|---|---|---|
| Bottled-in-Bond Heritage | `old-forester-1897-bottled-in-bond`, `heaven-hill-bottled-in-bond`, `new-riff-bib`, `old-fitzgerald-7-bib` (all 100 proof) | ≈ $33.83 |
| Finished Whiskey | `angels-envy-port-finish-bourbon` (port), `penelope-project-x-oloroso` (sherry), `kinsey-chardonnay-cask` (chardonnay), `chicken-cock-ryeteous-rye` (blonde ale) | ≈ $37.49 |
| Herradura Agave Ladder | `herradura-blanco` (Silver), `herradura-reposado`, `herradura-anejo`, `herradura-ultra` | ≈ $29.83 |

Shelf availability for these 12 bottles needs a bar check; the shelf file lists all of them.

## 4. Shelf text errors (for the Echo list Codex will generate from OutFront)

Vault records are label-verified unless noted; the shelf text is stale. No change needed if the Echo list is rebuilt from OutFront names.

| Shelf row | Shelf says | Vault / label | Fix |
|---|---|---|---|
| Baller Single Malt | 80 proof | 94 | Use Vault |
| Horse Soldier Small Batch | 90 proof | 95 | Use Vault |
| Jefferson's Very Small Batch | 82.3 proof | 88 (label photo 12/11) | Use Vault |
| Rebel Small Batch | 90 proof | 110 (Sean confirmed SBR) | Use Vault |
| Chicken Cock Ryeteous | 90 proof | 100 | Use Vault |
| Dead Rabbit | 84 proof | 88 | Use Vault |
| Bumbu Dark | 85 proof | 70 (US bottling) | Use Vault |
| Ironclad Monitor Blend | 90 proof | 86 | Use Vault |
| Ironclad Honey Cask | 90 proof | 101 | Label check |
| Middle West Wheated | 92 proof | 95 | Label check |
| Charles Goodnight | 91 proof | 115 | Label check |
| Sagamore Spirit | 83 proof | 93 (`sagamore-rye`) | Label check — the Vault may be the one that's wrong |
| Planteray Stiggins' Fancy Pineapple | "Overproof" | 80 proof | Use Vault |
| Don Fulano Feirente · Ron Batran #12 · Granja 100% Maguey | names | Don Fulano Fuerte · Ron Botran No. 12 · Granja Nómada Espadín | Use Vault |
| Stoli | "Russian" | Latvia (Stoli Group, Riga) | Use Vault |

No daily codes or customer data are in this document.
