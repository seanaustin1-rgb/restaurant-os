# Echo consolidated release

The working release is codex/echo-consolidated. It combines production photo work (#206) with the existing guest and flight implementation (#198). Continue work here and compare against current main before release.

## Entry points
- Guest Vault /vault
- Guest flights /vault/flights
- Staff dashboard /admin/spirit-vault
- Staff flight queue /admin/spirit-vault/flights
- Staff photos /admin/spirit-vault/photos
- Bottle360 live pilot https://bottle360-pilot.vercel.app

The independent Stone Grille /echos-reserve/vault/ remains live. Cut over its links to the approved OutFront guest route only after phone and guest access verification. Preserve the simple public spirits list and wine-coming-soon requirement. Do not silently remove the existing public experience.

## Public Vault landing (Dec 20, from #208)
- `/vault` without access serves `src/lib/spirit-vault/public-landing.ts`: black bar palette, the three experiences first (browse, find your pour, build a flight), "Already at the bar?" QR instructions, then a collapsed "Our cellar" list of published bottle names (no prices; placeholders filtered by `curatedText`). Canonical URL https://www.outfrontdata.com/vault.
- A valid table QR (`/v/<code>`) sets the venue-scoped cookie and lands on clean `/vault` with no second code entry. `/vault?k=<code>` is never served; it 303s to `/v/<code>` so a code never sits in a shareable URL.
- Share buttons on the public page and inside the unlocked Vault always share the public URL, never the address bar. A shared link opened elsewhere shows only the teasers.
- "Plan a visit" goes to https://stonegrilleandtaphouse.com/echos-reserve/ (verified live Dec 20). The website's link into the Vault is prepared separately by Codex in the Stone Grille Website workspace (`docs/vault-website-integration.md`, not in this repo).
- A finished four-hour visit can't restart on the same device that day (`startVisit`). Sean decided (Dec 20) that staff can add one extra hour: the guest's banner and the ended-visit page show a 6-character visit code; the bartender enters it under "Give a guest an extra hour" on `/admin/spirit-vault/queue`. One extension per visit, same venue day, works up to the end of that day even after the visit ran out. No migration.


- Reconcile 98 production-versus-Dec-14 catalog price differences against current Toast. These differences are not approved price changes.
- Keep the existing 72 uploaded photos and review the 14 held photos.
- Complete ECHO-CUTOVER.md with authenticated guest and bartender checks.
- Review pending guest-visit migrations and Clerk/environment setup. Existing quarter-ounce and queue migrations already exist in production.
- Verify 0.75-ounce flights and current price formula, queue handling, historical reprints and physical placemat alignment.
- Confirm curated flights. Production had no saved flights at audit.
- Consolidate superseded PRs only after this release is reviewed. #205 duplicates photo work already shipped in #206. #198 is incorporated here.
- No consumer Vault or barcode feature work until Echo's three workflows pass.

## Bottle360
The canonical source is tools/bottle360/Studio.html (v0.12.11). A local working copy is in OneDrive/Documents/Spirit Vault/Bottle360.
The encrypted live pilot is v0.12.10. The newer source has a simulated direct-upload test, but it is not yet deployed.
Local photo processing scripts and model are in tools/bottle360/workflow. Keep historical version folders until a verified release replaces them.
Missing-photo tracking is currently device-local and does not prove the production photo state.
Glass-edge cleanup and real iPhone capture/upload need acceptance checks.

## Integration decision
The photo uploader uses the deployed photo-staff authorization helper. Flight/menu pages retain their existing menuStaff helper, with the same venue-scoping behavior.
Keep BatchImport mounted when a Bottle360 message arrives so review state and active upload controls survive.