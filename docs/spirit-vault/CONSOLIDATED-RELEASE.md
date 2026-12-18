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

## Outstanding release work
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