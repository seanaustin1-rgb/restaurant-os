# Tasting notes + accolade-based "Why We Carry It" — 2026-12-12

Covers the 104 live Vault bottles (99 batch + 5 legacy). The 164 drafts come next, in a separate pass.

## Rules applied

- **Tasting note** (`tasting: {nose, palate, finish, sources[]}`): paraphrased from producer and critic notes, with sources listed. It lives on the shared `SpiritDefinition`. Sean's rewrite in admin is saved to `VenueSpirit.overrides.tasting` and takes priority on the guest page. If he clears all three fields, the published note comes back.
- **Recognition & Press**: every entry links to its source. An entry is `verified: true` only when the link goes to the publication, the competition or the producer, and the source gives a year. Entries cited through a retailer, the Daily Pour's score conversions, and undated entries stay `verified: false`. The page hides them until they are confirmed.
- **Why We Carry It**: built only from the top 2–3 verified accolades. A bottle with none keeps the Sean placeholder, which the page hides. No Claude-written reasons, no prices, no operator text.
- The press validator now accepts a year-only date (`"2020"`), because competitions publish a year.

## Totals

- Tasting notes: 102/104 (no note for 2 bottles: Boondocks 6 Year needs a label check; Ironclad Honey Cask has no published review)
- Press entries: 242. 171 verified and showing; the rest are hidden until confirmed
- Why We Carry It filled: 85/104

## No verified accolade, so Why We Carry It stays hidden

Sean's call: leave it blank, or confirm a hidden entry so it can show.

- `horse-soldier-small-batch-bourbon` (2 hidden entries)
- `the-glenlivet-12-year-old` (1 hidden entry)
- `chicken-cock-ryeteous-rye` (0 hidden entries)
- `michters-us1-small-batch-bourbon` (2 hidden entries)
- `willett-pot-still-reserve` (1 hidden entry)
- `boondocks-6-year-american-whiskey` (0 hidden entries)
- `ironclad-honey-cask` (0 hidden entries)
- `tomatin-dualchas` (1 hidden entry)
- `elvis-the-king-straight-rye` (0 hidden entries)
- `st-george-baller-single-malt` (1 hidden entry)
- `old-grand-dad` (1 hidden entry)
- `penelope-project-x-oloroso` (0 hidden entries)
- `rebel-small-batch-reserve` (1 hidden entry)
- `wild-turkey-81` (1 hidden entry)
- `penelope-valencia` (1 hidden entry)
- `jack-daniels-old-no-7` (2 hidden entries)
- `four-walls-whiskey` (0 hidden entries)
- `melvale-straight-rye`
- `rebel-bottled-in-bond` (award hidden until the Rebel 100 vs BiB label is confirmed) (0 hidden entries)

## Flags for Sean

- `middle-west-2xbbl-wheated-sherry-cask`: Both Middle West 2XBBL records describe the same Sherry Cask-Finished Bourbon. Possible duplicate; confirm with Sean.
- `new-riff-bib`: WWA 2026 World's Best Bourbon is cited via a retailer page; confirm on worldwhiskiesawards.com before publish.
- `bulleit-bottled-in-bond`: Thin tasting sources (community notes); Sean voice pass.
- `rebel-bottled-in-bond`: Accolade is for Rebel 100 (wheated, 100 proof); confirm the Echo bottle is the BiB label vs Rebel 100 before publish.
- `middle-west-wheated-bourbon`: Pr%f Best in Show cited via retailer page; confirm on the awards site before publish.
- `boondocks-6-year-american-whiskey`: LABEL CHECK: retail Boondocks 6 Year appears only as the Port-barrel-finished straight bourbon (90 proof); record says 86 proof. No tasting note written until the bottle is confirmed.
- `ironclad-honey-cask`: No published review or award found online. Tasting note needs Sean (or distillery sheet).
- `penelope-project-x-oloroso`: Project X is a single-barrel series (Oloroso, Cognac, PX, Oloroso+Cognac). Record says 108 proof, which matches the Oloroso & Cognac double finish; confirm label.
- `rebel-small-batch-reserve`: Current label is 110 proof (older bottles 90.6). Confirm which is on the shelf.
- `middle-west-straight-rye`: Record id says "straight-rye" but display name is Ported Pumpernickel Rye; notes follow the display name.
- `four-walls-whiskey`: Four Walls cites "92 Points" on its site for the core Irish American blend, not Bartender's Blend; left off.
- `new-riff-single-barrel-bourbon`: SFWSC Gold (2022) is cited only by a distributor (skurnik.com), so it's hidden until confirmed.
- `whistlepig-piggyback-6-year-bourbon`: Thin palate/finish sources; Sean voice pass.
- `chicken-cock-5-year`: Confirm this is the 90-proof Kentucky Straight Bourbon the WhiskyCast score covers. Existing venue-event press entry (Feb whiskey dinner) is operator data — kept, still unverified.
- `macallan-12-double-cask`: Dropped the unverified "International Spirits Challenge Gold" entry; no source found.
- `diplomatico-reserva-exclusiva`: Dropped the unverified "International Rum Conference, Madrid Gold" entry; no source found.
