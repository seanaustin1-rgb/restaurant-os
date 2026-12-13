# Echo cutover checklist

Reference #196. This checklist does not authorize deployment. Leave the current site in place while testing.

1. Confirm the preview build commit, Echo venue, published inventory and Toast prices with Claude’s exception list. Check that flights use current pours. An empty availability value means untracked, so staff must still confirm stock.
2. In the approved venue environment, run `npx tsx scripts/export-echo-shelf.ts echo-preview.json` with a new filename. It reads only published listings and emits category, subcategory and name. Review every addition and removal. Never replace a shared website file without checking other consumers.
3. On a staging copy of Echo, use the export as a dedicated menu feed. Retain an approved last-known menu as fallback. Remove the embedded legacy catalog fallback before switching. Keep the public page price-free, add “Wine list coming soon” and link to https://www.outfrontdata.com/vault. Check all categories, including dessert whiskey. Do not force a match by deleting unmatched shelf bottles.
4. With a test staff account, print the daily card at /admin/spirit-vault/today. Confirm another venue cannot issue Echo credentials. On two phones, scan, search, view a bottle, open a house flight and build a custom one. Check print fit and manual code entry. Use the daily card alongside the Echo-format mat, which has no credentials. Verify expired codes fail. No guest order is submitted.
5. After approval, back up the currently served Echo page, menu, redirect rules and static Vault. Record the previous deployment and checksums. Switch only after the OutFront guest flow passes. For the legacy directory and its index only, use a temporary redirect to the canonical Vault. Example for the legacy vault directory’s Apache configuration, subject to host review:

```apache
RewriteEngine On
RewriteRule ^(index\.html)?$ https://www.outfrontdata.com/vault [R=302,L,QSD]
```

6. Test both old URLs and printed codes on cellular. Confirm a single redirect to the expected host and no forwarded query credentials. Replace printed daily cards each service day. If access fails, remove the temporary rule, restore the saved site files and revert the application deployment as appropriate. Use the printed menu during recovery.
## Echo flight pricing — December 13, 2026

Use the approved menu price in the Vault. Reconcile Toast to the menu. A different Toast button price must not override a menu price. No automatic POS order or Toast update is performed here.

- For 3 or 4 spirits use ¾ oz each. Calculate the base by summing each selected menu price × 0.75 ÷ its menu ounces, then round the base once to cents, half up. With Echo’s 1½ oz menu this is half the sum.
- For 2 or 5 spirits retain 1 oz per pour and per-component cent rounding for the base.
- Sean’s approved tasting premium (December 13): multiply the base flight price by 1.15, then round UP to the next $0.50 increment. A total already on a half-dollar boundary stays there. Apply this once to all 2–5-pour flights, including guest budget checks and staff saves; include it in the displayed total. Example: the $17.13 base becomes $20.00; a $20.00 base becomes exactly $23.00. Formula version: `menu_flight_15pct_ceil050_v3`. Line amounts share the final price proportionally and add exactly to the total.
- On create or edit the server recalculates from the current venue offers. Guest custom selections use the primary menu offer. Saved house flights keep their original serving sizes and price snapshots until reviewed and re-saved. Changing publication status alone does not reprice them. Re-save existing flights to apply the premium and check revised house-flight totals before publishing.
- Before release, Sean applies the reviewed precision migration 20261213090000_flight_quarter_ounces using the normal migration process. It widens SpiritFlightItem.pourSizeOz from one decimal place to two without changing stored volumes. Otherwise the database rounds 0.75 to 0.8 and the application rejects the save. No production migration is included in the test run.
- On staging, save and reload a three-pour and four-pour draft. Confirm the menu total, guest page, prep sheet and both mats agree. Review any existing 1 oz three- and four-pour flights before service and re-save those that should change.
