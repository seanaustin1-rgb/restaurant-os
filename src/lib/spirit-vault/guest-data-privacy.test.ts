import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// docs/spirit-vault/spirit-vault-data.js is inlined into the public Bluehost
// Vault page, drafts included, so anyone can read it in the page source.
// Purchasing details (invoice cost, licensee discount, tax, distributor terms)
// must never be stored in it. Keep them in Liquor Pricing.xlsx / operator data.
const DATA = readFileSync(join(process.cwd(), "docs/spirit-vault/spirit-vault-data.js"), "utf8");

const FORBIDDEN = [
  /invoice\s+cost/i,
  /licensee\s+discount/i,
  /wholesale/i,
  /bottle\s+cost/i,
  /\bless\s+\d+%/i,
  /sales\s+tax/i,
];

describe("Spirit Vault guest data privacy", () => {
  it.each(FORBIDDEN.map((re) => [re.source, re] as const))("contains no purchasing detail: %s", (_label, re) => {
    const line = DATA.split("\n").findIndex((l) => re.test(l));
    expect(line, `found on line ${line + 1}`).toBe(-1);
  });
});
