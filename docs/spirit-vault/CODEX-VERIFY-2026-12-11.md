# Spirit Vault — Codex verification queue (2026-12-11)

**Owner:** Codex (verify + edit) → Sean (voice fields, tasting sanity check, publish).
**Context:** Echo's printed menu was rebuilt on 2026-12-11 (282 bottles, matched to the Toast
"Echos Spirits" menu). The Vault only covered 110 bottles, mostly whiskey. Claude drafted
**165 new records** so the Vault matches the menu, then handed fact-checking to you.

## What changed in this PR

1. **165 DRAFT records** appended to `BATCH` in `spirit-vault-data.js` (block marked
   `2026-12-11 menu build-out`). Every one is `recordStatus:'draft'`,
   `publicationStatus:'draft'`, `verificationStatus:'unverified'`, `sources:[]`,
   `priceUsd:null`. Guests cannot see them; review at `?review=1`.
2. **5 off-menu bottles unpublished** (`publicationStatus` → draft, record kept):
   `widow-jane-12-year`, `ironclad-small-batch-bourbon`, `mr-boston-scotch`,
   `seagrams-7-crown`, `seagrams-vo`. Guest count 109 → 104.
3. **Prices hidden in the guest Vault.** Sean (2026-12-11): *no pricing on the website.*
   The price tile in the hero and the price in vault cards are removed; hero specs are now
   Proof · Age · Category. Commerce data is untouched (still in the record, still imported).
4. **Bottle silhouette by category** (the Phase-1.5 item): `makeBatchSpirit` now maps
   Agave/Gin/Vodka → `tequila` (clear) and Rum/Amaro/Aperitivo/Vermouth/Digestivo → `rum`.
   Whiskey categories keep `bourbon`; existing records are unchanged.
5. **Draft cue card** now reads "Draft · pending verification" instead of the hard-coded
   "Dossier reviewed July 26, 2026".
6. Test count fixtures updated (110 → 275 records, 109 → 104 published, unpriced drafts
   skip price observations). `npm test` green.

## How these drafts were made (read before trusting any field)

- Written from general product knowledge, **no web sources consulted, no URLs attached.**
- Proof is filled only where Claude was confident; otherwise `proofN:null` +
  `proofDisplay:'Pending'`. Age is `NAS`/category-rule text unless known.
- Flavor axes, body/finish, topNotes and pairings are a **first-pass proposal**. Sean's
  palate is the authority (CONTENT-WORKFLOW.md).
- Every record carries a `sourcingLimitations` entry saying it is unsourced, plus
  specific flags (below) for anything Claude knew it was unsure of.
- No awards/press, no `paths`, no `whyWeCarry`/Sean voice fields were written.
- Known template gap: `makeBatchSpirit` still stamps `reviewedAt:'2026-07-26'` on every
  record, so the importer would write `knowledgeReviewedAt=2026-07-26` for these drafts.
  Set the real date when you verify (or make `reviewedAt` config-driven).

## Your job, per record

1. **Identity first.** Confirm the exact bottle Echo pours (several are flagged
   IDENTITY). If you can't, leave it draft and note why.
2. Verify proof, age, producer, distillery/location, production rows against a
   producer page (or control-state listing, typed as such). Add `sources:[{url,…}]`.
3. Fix or cut any claim you can't source. Unknown = null, never invented.
4. Sanity-check flavor axes/topNotes against consensus notes; leave final call to Sean.
5. Set `verificationStatus` (`partially-sourced` / `source-reviewed`) and, when ready,
   `recordStatus:'reviewed'`. **Do not set `publicationStatus:'published'`** — that is
   Sean's step after his voice/palate pass.
6. Same rules as ADD-A-SPIRIT.md / CONTENT-WORKFLOW.md (binding).

## Queue (165) — flags Claude raised


### Bourbon (9)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `bombergers-declaration` | Bomberger's Declaration | 108 | Proof varies by release year; confirm Echo bottle. |
| `fiddler-georgia-heartwood` | Fiddler Georgia Heartwood Bourbon | Pending | Finish details, age and proof need confirming. |
| `fiddler-toasted` | Fiddler Toasted Bourbon | Pending | Age and proof need confirming. |
| `jeffersons-straight` | Jefferson's Straight Bourbon | Pending | Identity: Echo also pours Jefferson’s Very Small Batch (already in Vault as jeffersons-small-batch-bourbon). Confirm which Jefferson’s bottle this is (Reserve, Ocean, etc.) before publishing. |
| `mash-bill-kentucky-straight` | Mash Bill Kentucky Straight Bourbon | Pending | Producer, age and proof need confirming. |
| `old-fitzgerald-7-bib` | Old Fitzgerald Bottled in Bond 7 Year | 100 | Allocated: confirm the age of Echo’s bottle; Old Fitz BiB ships in rotating age statements. |
| `penelope-cigar-blend` | Penelope Cigar Blend | Pending | Finish casks and proof need confirming. |
| `willett-family-estate-cask-strength` | Willett Family Estate Cask Strength | Pending | Allocated. Age and proof vary by barrel; record Echo’s bottle details. |
| `willett-small-batch-bourbon` | Willett Small Batch Bourbon | Pending | Identity: confirm which Willett this is (e.g. Family Estate Small Batch) and its proof. |

### Rye (5)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `basil-hayden-golden-rye` | Basil Hayden Golden Rye | Pending | Identity: confirm the exact Basil Hayden rye release, its mash and proof. |
| `chicken-cock-island-rye` | Chicken Cock Island Rye | Pending | Allocated. Finish cask, age and proof need confirming. |
| `michters-us1-single-barrel-rye` | Michter's US*1 Single Barrel Rye | 84.8 | — |
| `whistlepig-15-year` | WhistlePig 15 Year Estate Oak Rye | 92 | Echo lists this as a single barrel; confirm bottle (Estate Oak vs a single-barrel pick) and proof. |
| `willett-small-batch-rye` | Willett Small Batch Rye | Pending | Identity and proof need confirming. |

### Tennessee (1)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `jack-daniels-single-barrel` | Jack Daniel's Single Barrel Select | 94 | — |

### American Whiskey (2)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `michters-us1-american` | Michter's US*1 American Whiskey | 83.4 | — |
| `michters-us1-sour-mash` | Michter's US*1 Sour Mash | 86 | — |

### Scotch (1)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `johnnie-walker-green-15` | Johnnie Walker Green Label 15 Year | 86 | — |

### Irish (3)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `the-dubliner` | The Dubliner Irish Whiskey | 80 | Confirm proof and that this is the standard (not Honeycomb). |
| `jameson-distillers-batch` | Jameson Distiller's Batch | Pending | New release: confirm specs and proof. |
| `redbreast-12` | Redbreast 12 Year Single Pot Still | 80 | — |

### Agave (43)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `1800-blanco` | 1800 Blanco | 80 | — |
| `aman-blanco` | Aman Blanco | Pending | Producer, NOM and proof need confirming. |
| `casamigos-blanco` | Casamigos Blanco | 80 | — |
| `el-jimador-blanco` | El Jimador Blanco | 80 | — |
| `el-luchador-blanco` | El Luchador Blanco | 110 | Distillery and NOM need confirming. |
| `herradura-blanco` | Herradura Blanco | 80 | Confirm 45-day rest. |
| `herradura-ultra` | Herradura Ultra Cristalino Añejo | 80 | — |
| `lalo-blanco` | Lalo Blanco | 80 | — |
| `mi-campo-blanco` | Mi Campo Blanco | 80 | — |
| `mijenta-blanco` | Mijenta Blanco | 80 | — |
| `mijenta-maestra-2` | Mijenta Maestra Selection No. 2 | Pending | Edition details and proof need confirming. |
| `milagro-silver` | Milagro Silver | 80 | — |
| `patron-silver` | Patrón Silver | 80 | — |
| `rey-supremo-rosa` | Rey Supremo Gran Reserva Rosa | Pending | Cask type, age and proof need confirming. |
| `santaleza-blanco` | Santaleza Blanco | 80 | Producer and NOM need confirming. |
| `tres-agaves-organic-blanco` | Tres Agaves Organic Blanco | 80 | — |
| `zumbador-blanco` | Zumbador Blanco | Pending | Producer, NOM and proof need confirming. |
| `1800-reposado` | 1800 Reposado | 80 | — |
| `adictivo-reposado` | Adictivo Reposado | Pending | Producer, rest and proof need confirming. |
| `agavales-reposado` | Agavales Reposado | 80 | Confirm 100% agave vs mixto. |
| `casamigos-reposado` | Casamigos Reposado | 80 | Confirm 7-month rest. |
| `don-ramon-punta-diamante-reposado` | Don Ramón Punta Diamante Reposado | Pending | Proof and rest need confirming. |
| `el-jimador-reposado` | El Jimador Reposado | 80 | — |
| `el-luchador-reposado` | El Luchador Reposado | Pending | Proof and rest need confirming. |
| `herradura-reposado` | Herradura Reposado | 80 | Confirm 11-month rest. |
| `mi-campo-reposado` | Mi Campo Reposado | 80 | Confirm wine-barrel type. |
| `milagro-reposado` | Milagro Reposado | 80 | — |
| `skelly-reposado` | Skelly Reposado | Pending | Producer, NOM, rest and proof need confirming. |
| `terralta-reposado` | Terralta Reposado | 80 | Confirm proof (Terralta also bottles at 110). |
| `tita-dona-celia-reposado` | Tita Doña Celia Reposado | Pending | Producer, NOM, rest and proof need confirming. |
| `zumbador-reposado` | Zumbador Reposado | Pending | Producer, rest and proof need confirming. |
| `123-organic-anejo` | 123 Organic Organic Añejo (Tres) | 80 | — |
| `1800-anejo` | 1800 Añejo | 80 | — |
| `casamigos-anejo` | Casamigos Añejo | 80 | — |
| `don-fulano-anejo` | Don Fulano Añejo | 80 | Confirm cask program and age. |
| `don-ramon-anejo` | Don Ramón Añejo | Pending | Proof and age need confirming. |
| `el-jimador-anejo` | El Jimador Añejo | 80 | — |
| `el-jimador-cristalino` | El Jimador Cristalino | 80 | Confirm base age (añejo vs reposado). |
| `herradura-anejo` | Herradura Añejo | 80 | Confirm 2-year age. |
| `milagro-cristalino` | Milagro Añejo Cristalino | 80 | — |
| `zumbador-anejo` | Zumbador Añejo | Pending | Producer, age and proof need confirming. |
| `fosforo-mezcal` | Fósforo Mezcal Artesanal | Pending | Agave variety, region and proof need confirming. |
| `granja-mezcal` | Granja 100% Maguey | Pending | Producer, agave variety and proof need confirming. |

### Gin (40)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `135-east-hyogo-dry-gin` | 135° East Hyōgo Dry Gin | 84 | Confirm proof. |
| `barr-hill-tom-cat` | Barr Hill Tom Cat | 86 | Confirm proof and barrel time. |
| `bluecoat-barrel-aged` | Bluecoat Barrel Finished | 94 | Confirm proof (94 vs 94.6) and rest length. |
| `boatyard-double-gin` | Boatyard Double Gin | 92 | Confirm proof. |
| `bombay-sapphire-london-dry-gin` | Bombay Sapphire London Dry Gin | 94 | — |
| `the-botanist-islay-dry-gin` | The Botanist Islay Dry Gin | 92 | — |
| `citadelle-original` | Citadelle Original Dry Gin | 88 | — |
| `citadelle-rouge` | Citadelle Rouge | Pending | Botanical list and proof need confirming. |
| `empress-1908-indigo` | Empress 1908 Indigo Gin | 85 | Confirm proof (85 vs 84). |
| `fabbri-amarena-cherry-gin` | Fabbri Amarena Cherry Gin | Pending | Proof and whether it is a gin or a gin liqueur need confirming. |
| `fabbrizii-rusagni` | Fabbrizii Rusagni Gin | Pending | Producer, botanicals and proof need confirming. |
| `fords-london-dry` | Fords London Dry Gin | 90 | — |
| `fords-sloe-gin` | Fords Sloe Gin No. 02 | Pending | Confirm proof. |
| `gin-mare-mediterranean-gin` | Gin Mare Mediterranean Gin | 85.4 | — |
| `glendalough-rose-gin` | Glendalough Rose Gin | Pending | — |
| `gray-whale-gin` | Gray Whale Gin | 86 | — |
| `haavaldsen-kimerud-botanical` | Haavaldsen Kimerud Botanical Gin | Pending | Producer, botanicals and proof need confirming. |
| `haavaldsen-kimerud-pink` | Haavaldsen Kimerud Pink Gin | Pending | Producer, botanicals and proof need confirming. |
| `hendricks-gin` | Hendrick's Gin | 88 | — |
| `hendricks-oasium` | Hendrick's Oasium | Pending | — |
| `hendricks-orbium` | Hendrick's Orbium | Pending | — |
| `lighthouse-gin` | Lighthouse Gin | Pending | — |
| `market-alley-gin` | Market Alley Gin | Pending | Producer, origin, botanicals and proof need confirming. |
| `mcqueen-and-the-violet-fog` | McQueen and the Violet Fog Gin | Pending | Producer location and proof need confirming. |
| `monkey-47-schwarzwald-dry-gin` | Monkey 47 Schwarzwald Dry Gin | 94 | — |
| `nolets-silver` | Nolet's Silver Dry Gin | 95.2 | — |
| `porters-orchard-gin` | Porter's Orchard Gin | Pending | — |
| `porters-tropical-old-tom` | Porter's Tropical Old Tom | Pending | — |
| `prairie-organic-gin` | Prairie Organic Gin | 80 | — |
| `principe-de-los-apostoles-mate-gin-rosa` | Príncipe de los Apóstoles Mate Gin Rosa | Pending | — |
| `roku-japanese-gin` | Roku Japanese Gin | 86 | — |
| `sipsmith-london-dry-gin` | Sipsmith London Dry Gin | 83.2 | — |
| `st-george-botanivore-gin` | St. George Botanivore Gin | 90 | — |
| `st-george-dry-rye-reposado-gin` | St. George Dry Rye Reposado Gin | 99 | Confirm proof and cask type. |
| `st-george-valley` | St. George Terroir Gin | 90 | Echo menu lists "St. George Valley Gin". St. George makes Terroir, Botanivore and Dry Rye; confirm which bottle this is. |
| `sweet-gwendoline-french-gin` | Sweet Gwendoline French Gin | Pending | — |
| `tanqueray-london-dry` | Tanqueray London Dry Gin | 94.6 | — |
| `tarquins-blood-orange-gin` | Tarquin's Blood Orange Gin | Pending | — |
| `bluecoat-american-dry-gin` | Bluecoat American Dry Gin | 94 | Confirm proof (94 vs 94.6). |
| `browne-nw-botanical` | Browne NW Botanical Gin | Pending | Producer, location and proof need confirming. |

### Rum (20)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `angostura-white-oak-rum` | Angostura White Oak Rum | 80 | Confirm age and proof. |
| `bumbu-dark` | Bumbu The Original (Dark) | 70 | Confirm proof (70) and whether Echo pours The Original. |
| `diplomatico-mantuano` | Diplomático Mantuano | 80 | Confirm age statement. |
| `diplomatico-extra-anejo` | Diplomático Extra Añejo | Pending | Identity: confirm which Diplomático release this is (e.g. Selección de Familia, Ambassador, or a single-vintage Extra Añejo), plus proof and age. |
| `don-q-151` | Don Q 151 | 151 | — |
| `don-q-double-aged-cognac` | Don Q Double Aged Cognac Cask Finish | 80 | Confirm proof and base age. |
| `goslings-black-seal` | Goslings Black Seal Rum | 80 | — |
| `kasama-7-year` | Kasama 7 Year Small Batch Rum | 80 | Confirm cask type and proof. |
| `maison-peyrat-moko` | Maison Peyrat Moko Dark Rum | Pending | Producer, origin, age and proof need confirming. |
| `mount-gay-black-barrel` | Mount Gay Black Barrel | 86 | — |
| `planteray-3-stars` | Planteray 3 Stars | 82 | Formerly Plantation. Confirm proof. |
| `planteray-stiggins-fancy-pineapple` | Planteray Stiggins’ Fancy Pineapple | 80 | Confirm proof (80 vs 86). |
| `don-q-gran-reserva-xo` | Don Q Gran Reserva Añejo XO | 80 | Confirm age range and solera/sherry details. |
| `hidden-still-spiced` | Hidden Still Spiced Rum | Pending | Producer location and proof need confirming. |
| `myers-original-dark` | Myers's Original Dark Rum | 80 | — |
| `papas-pilar-blonde` | Papa's Pilar Blonde Rum | 84 | Confirm sources of the rums and proof. |
| `papas-pilar-dark-rye-barrel` | Papa's Pilar Dark Rum · Rye Barrel Finish | Pending | Confirm finish details and proof. |
| `papas-pilar-sherry-cask` | Papa's Pilar Dark Rum · Sherry Cask Finish | Pending | Confirm finish details and proof. |
| `ron-batran-12` | Ron Batrán No. 12 Reserva Superior | Pending | Producer, origin, age basis (solera vs minimum) and proof need confirming. |
| `zaya-gran-reserva-16` | Zaya Gran Reserva 16 Year | 80 | Confirm age basis, origin and proof. |

### Vodka (14)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `belvedere-organic` | Belvedere Organic Infusions | Pending | Identity: confirm whether this is Belvedere Organic Infusions (flavored) or an unflavored organic release, plus proof. |
| `boyd-blair-potato` | Boyd & Blair Potato Vodka | 80 | Confirm producer entity name and proof. |
| `chopin-potato` | Chopin Potato Vodka | 80 | — |
| `crop-meyer-lemon` | Crop Organic Meyer Lemon | 70 | Confirm producer and proof (70 vs 80). |
| `crop-spiced-pumpkin` | Crop Organic Spiced Pumpkin | 70 | Confirm producer and proof. |
| `double-cross-vodka` | Double Cross Vodka | 80 | Confirm distillation and filtration counts. |
| `figenza-fig` | Figenza Mediterranean Fig Vodka | 80 | Confirm producer origin and proof. |
| `grey-goose` | Grey Goose Vodka | 80 | — |
| `haku` | Haku Japanese Vodka | 80 | — |
| `ketel-one` | Ketel One Vodka | 80 | — |
| `pomela-pomelo` | Pomela Pomelo Vodka | Pending | Producer, origin and proof need confirming. |
| `prairie-organic-cucumber` | Prairie Organic Cucumber | 70 | Confirm proof. |
| `stoli` | Stoli Vodka | 80 | Confirm current production country. |
| `titos-handmade` | Tito's Handmade Vodka | 80 | — |

### Amaro (12)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `averna` | Averna Amaro Siciliano | 58 | — |
| `braulio` | Braulio Amaro Alpino | 42 | — |
| `cynar` | Cynar Artichoke Amaro | 33 | — |
| `fabbrizii-amaro` | Fabbrizii Amaro | Pending | Producer, recipe and proof need confirming. |
| `fernet-branca` | Fernet-Branca Fernet | 78 | — |
| `hypatia-rubi` | Hypatia Rubi | Pending | Producer, origin, recipe and proof need confirming. |
| `lo-fi-gentian` | Lo-Fi Gentian Amaro | 35 | Confirm proof. |
| `amaro-montenegro` | Montenegro Amaro | 46 | — |
| `nonino-quintessentia` | Nonino Quintessentia Amaro | 70 | — |
| `nonino-riserva` | Nonino Amaro Riserva | Pending | Confirm release name, age and proof. |
| `rupes-amaro` | Rupes Amaro | Pending | Producer, origin, recipe and proof need confirming. |
| `vigo-amaro` | Vigo Amaro | Pending | Producer, origin, recipe and proof need confirming. |

### Aperitivo (6)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `aperol` | Aperol Aperitivo | 22 | — |
| `campari` | Campari Bitter | 48 | US proof is 48 (some markets 50); confirm Echo bottle. |
| `dubonnet-rouge` | Dubonnet Rouge | 38 | US version is made by Heaven Hill; confirm. |
| `fabbri-marendry` | Fabbri Marendry | Pending | Recipe and proof need confirming. |
| `galliano-laperitivo` | Galliano L'Aperitivo | 48 | Confirm proof (48). |
| `luxardo-bitter-bianco` | Luxardo Bitter Bianco | 60 | Confirm proof (60). |

### Vermouth (7)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `cinzano-1757` | Cinzano 1757 Vermouth di Torino Rosso | 32 | Menu reads "Bottega Cinzano 1757"; confirm bottle and proof. |
| `carlo-alberto-riserva` | Carlo Alberto Vermouth Riserva | Pending | Producer, color (red vs white) and proof need confirming. |
| `casa-mariol-blanc` | Casa Mariol Vermut Blanc | Pending | Confirm proof. |
| `casa-mariol-negre` | Casa Mariol Vermut Negre | Pending | Confirm proof. |
| `cinzano-rosso` | Cinzano Rosso | 30 | — |
| `la-copa-extra-seco` | González Byass La Copa Extra Seco | Pending | Confirm base wines and proof. |
| `spatola-sweet` | Spatola Sweet Vermouth | Pending | Producer, origin and proof need confirming. |

### Digestivo (2)

| id | Bottle | Proof | Flags |
|---|---|---|---|
| `haavaldsen-aquavit` | Haavaldsen Aquavit | Pending | Producer, cask aging and proof need confirming. |
| `il-tramonto-limoncello` | Il Tramonto Limoncello | Pending | Producer, origin and proof need confirming. |

## Mapping notes (menu ↔ existing Vault records) worth a second look

These menu bottles were matched to **existing** published records; confirm the record is
the same expression Echo now pours:
- Boondocks 6 Yr *Port Barrel* → `boondocks-6-year-american-whiskey` (record is the standard 6 yr)
- Old Grand-Dad *7 Yr* → `old-grand-dad` (record is the NAS Bottled-in-Bond)
- Old Elk *Straight* → `old-elk-blended-straight-bourbon`
- Middle West Double Cask *Sherry Cask 6 Yr* → `middle-west-2xbbl-bourbon-solera`;
  Double Cask *Oloroso Wheat 5 Yr* → `middle-west-2xbbl-wheated-sherry-cask`
- WhistlePig *100 Proof* (rye) → `whistlepig-10-year-rye`; WhistlePig *6 Yr* (bourbon) →
  `whistlepig-piggyback-6-year-bourbon`
- Rebel *B&B 100 Proof 6 Yr* → `rebel-bottled-in-bond`
- Calumet Farm is on the menu again; its record (`calumet-farm-8-year-bourbon`) is still
  draft pending Sean's 8 vs 15 yr call.
- Dessert/flavored whiskeys (Crown flavors, Screwball, American Honey, Yukon Jack,
  Blackland, JD Honey/Blackberry, Dubliner Honeycomb) are **intentionally not in the
  Vault** (Sean, 2026-07-28).
