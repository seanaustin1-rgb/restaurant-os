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
