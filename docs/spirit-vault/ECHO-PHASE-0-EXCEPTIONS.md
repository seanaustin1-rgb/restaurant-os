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

**Shelf ↔ Vault result:** 12 shelf rows are flavored/dessert whiskeys, which the Vault excludes by rule. 268 rows map one-to-one to a Vault ID: 264 published records plus 4 held drafts (Diplomático Extra Añejo, Maison Peyrat Moko, Spatola Sweet, Mash Bill Kentucky Straight). One row and one published record still need a decision (§1).

## 1. Identity decisions (Sean)

Resolved 12/13 (mapped in the CSV):
- **WhistlePig:** two bottles: the 100-proof 10-year rye (`whistlepig-10-year-rye`) and the bourbon (`whistlepig-snout-to-tail-10-year-bourbon`). The shelf row "WhistlePig 100 Proof · Straight Rye" is the bourbon; its shelf text should read Snout-to-Tail 10 Yr Bourbon, 88 proof.
- **Middle West:** "Double Cask Sherry Cask 6 Yr" = the sherry-cask-finished bourbon (`middle-west-2xbbl-bourbon-solera`); "Double Cask Oloroso Wheat 5 Yr" = the oloroso wheated whiskey (`middle-west-2xbbl-wheated-sherry-cask`).

Still open:

| Shelf row | Vault ID(s) | Discrepancy | Proposed fix |
|---|---|---|---|
| Chicken Cock 5 Yr · Chicken Cock Small Batch 5 Yr | `chicken-cock-5-year` (90), `chicken-cock-small-batch-bourbon` (100) | Two 5-year rows. Toast: Chicken Cock Small Batch is $15.25 now, $13.25 should be; Vault shows $16.50. | Confirm both bottles exist; if one, drop a row and set one price. |

## 2. Prices — menu is correct; Toast gets corrected

**Decision (Sean, 12/13):** the printed-menu prices follow the pricing model and are correct. The Vault already shows them on all three copies, so nothing changes in the Vault. Toast is corrected to match.

**Toast is the price source (Sean 12/14).** Echo prices follow the pricing model: 1.5 oz pour cost × 2.2 + $5, rounded to $0.25, $8 minimum, rail and rail-line flavors $6.50, allocated bottles priced on scarcity. Sean brought the Echos Spirits menu in line with the model on 12/14. The old `toast-price-corrections.csv` was built from pre-model menu prices and is retired; don't key it into Toast. The Vault now carries Toast's 12/14 prices; the snapshot is [`toast-echo-prices-2026-12-14.csv`](toast-echo-prices-2026-12-14.csv). Printed spirits menus from before 12/14 need reprinting.

## 3. Launch checks

- **Planteray 3 Stars is the house rum** (Sean, 12/13). Vault: `planteray-3-stars`, $8.00 per the menu. Toast still lists it as a $1.50 rum upcharge at $6; it's in the corrections file.
- **Michter's:** distinct and correct in the Vault. `michters-us1-single-barrel-rye` (Rye, 84.8, $10.75) ≠ `michters-us1-american` (American Whiskey, 83.4, $10.75) ≠ `michters-us1-sour-mash` (American Whiskey, 86). Toast still has the Single Barrel Rye button in the wrong group ("→ WHISKEY" on the worklist).
- **Pour size:** every Vault price is a 1.5 oz pour; Flights are 2–4 pours, ¾ oz each (Sean 12/14). Total = half the sum of menu prices, plus a 15% tasting premium, rounded up to the next $0.50 (Sean 12/14, #198).

### Proposed house flights (4 × ¾ oz; totals include the 15% premium)

| Flight | Pours (Vault ID) | Total |
|---|---|---|
| Bottled-in-Bond Heritage | `old-forester-1897-bottled-in-bond`, `heaven-hill-bottled-in-bond`, `new-riff-bib`, `old-fitzgerald-7-bib` (all 100 proof) | $28.50 |
| Finished Whiskey | `angels-envy-port-finish-bourbon` (port), `penelope-project-x-oloroso` (sherry), `kinsey-chardonnay-cask` (chardonnay), `chicken-cock-ryeteous-rye` (blonde ale) | $29.00 |
| Herradura Agave Ladder | `herradura-blanco` (Silver), `herradura-reposado`, `herradura-anejo`, `herradura-ultra` | $26.00 |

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
| WhistlePig 100 Proof | "100 Proof · Straight Rye" | Snout-to-Tail 10 Yr Bourbon, 88 (Sean 12/13) | Use Vault |
| Planteray Stiggins' Fancy Pineapple | "Overproof" | 80 proof | Use Vault |
| Don Fulano Feirente · Ron Batran #12 · Granja 100% Maguey | names | Don Fulano Fuerte · Ron Botran No. 12 · Granja Nómada Espadín | Use Vault |
| Stoli | "Russian" | Latvia (Stoli Group, Riga) | Use Vault |

No daily codes or customer data are in this document.
