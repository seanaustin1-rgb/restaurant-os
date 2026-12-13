# Phase 0 — One Vault for Echo

**Start here, Claude.** As of December 13, 2026, the public Echo list, static Vault and gated OutFront Vault coexist. This is a coordination PR. No cutover has occurred. Guest service comes first, bartender tools second. Keep management reporting, wine and beer off the launch path.

## 1. Now — work in parallel

**Claude owns catalog and content.** Start with a read-only comparison. Match the [Echo shelf](https://stonegrilleandtaphouse.com/echos-reserve/#spirits-library), [static dossiers](https://stonegrilleandtaphouse.com/echos-reserve/vault/), repo data and an authorized export of OutFront’s published Echo listings by stable ID. Compare aliases manually. The earlier 281 shelf rows and 265 static dossiers are different measures. Do not infer missing bottles by subtraction.

- Return a short exception list in a linked content PR. Include ID, discrepancy, evidence, proposed fix and any decision Sean needs to make. If a source is inaccessible, flag it and continue with the others.
- Prioritize launch pours and three proposed house flights. Check shelf availability, label, pour size and current Toast price. Verify Planteray as house rum and distinguish Michter’s Single Barrel Rye from American Whiskey. Follow the guest content rules in CLAUDE.md.
- Keep edits in the catalog or content docs. Preserve admin publication decisions. No re-import, site upload or changes to the guest engine.

**Codex owns integration.** Compare main with codex/flight-studio (badfc4a, unmerged at handoff). Review #159, #161, #162 and #163 for unique work, #177 for venue isolation and #170 for data-copy risk. Do not merge overlapping branches wholesale. Resolve access and availability checks before enabling guest flights. Codex owns routes, engine, printing and tests.

## 2. After catalog reconciliation — preview together

- Codex makes OutFront’s venue-approved records the source for guest listings and the limited public shelf. Echo shows names, categories, “Wine list coming soon” and an OutFront link. No public prices or full dossiers. Prepare the old URL redirect and a rollback copy without activating either.
- Codex checks search, similar pours, house flights, custom flight review and staff printing. Keep daily credentials off guest prints. Stage optional anonymous feedback. Bottle360 should attach reviewed media to existing IDs. Missing photos do not delay service.
- **Claude resumes when Codex posts the preview link and commit.** Compare the featured bottles and flights to the exception list, check for draft or placeholder copy, then report pass or blockers with affected IDs. Never post daily codes or private customer data.

## 3. Before the first shift — release decision

- [ ] Confirm the correct venue, published inventory and prices. Verify another venue cannot issue Echo codes or print Echo staff sheets.
- [ ] Scan a fresh staff QR on iPhone and Android without an OutFront login. Check manual entry and expired codes. Test a bottle, a house flight and a custom lineup shown to the bartender. No automatic POS order.
- [ ] Print a five-pour legal landscape sheet at actual size. Check glass fit, text clearance and the separate daily QR card.
- [ ] Codex reports remaining blockers to Sean. Obtain explicit approval for each merge, production data action and Bluehost change. Sean handles production imports or migrations.

After OutFront passes, point all new guest QR materials there. Redirect the legacy Vault temporarily, test existing printed links and retain rollback until service is verified. If access fails, restore the prior approved routing and use the printed menu. Do not bypass the gate.

**Next shift.** Claude logs content corrections. Codex handles guest issues first, then the dedicated bartender handoff and printing interface. Track engagement and reporting separately.
