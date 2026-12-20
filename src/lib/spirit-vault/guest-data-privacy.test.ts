import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// docs/spirit-vault/spirit-vault-data.js is inlined into the public Bluehost
// Vault page, drafts included, so anyone can read it in the page source.
// Purchasing details (invoice cost, licensee discount, tax, distributor terms)
// must never be stored in it. Keep them in Liquor Pricing.xlsx / operator data.
const DATA = readFileSync(join(process.cwd(), "docs/spirit-vault/spirit-vault-data.js"), "utf8");

const FORBIDDEN = [
  /invoice[\s_-]*cost/i, // also invoiceCost, invoice_cost
  /licensee[\s_-]*discount/i, // also licenseeDiscount
  /wholesale/i,
  /bottle[\s_-]*cost/i, // also bottleCost
  /unit[\s_-]*cost/i,
  /\bless\s+\d+%/i,
  /\d+%\s+(?:licensee\s+)?discount/i, // "10% discount"
  /sales[\s_-]*tax/i, // also salesTax
  /distributor[\s_-]*(?:terms|price|cost)/i, // also distributor_cost
];

describe("privacy patterns", () => {
  it.each([
    "invoice cost $40.99",
    '"invoiceCost": 40.99',
    "bottleCost: 36.89",
    "10% discount",
    "distributor terms net 30",
    "unit_cost 12",
    "licenseeDiscount: 0.1",
    "salesTax: 0.06",
    "distributor_cost: 30",
  ])("catch %s", (sample) => {
    expect(FORBIDDEN.some((re) => re.test(sample))).toBe(true);
  });
});

describe("Spirit Vault guest data privacy", () => {
  it.each(FORBIDDEN.map((re) => [re.source, re] as const))("contains no purchasing detail: %s", (_label, re) => {
    const line = DATA.split("\n").findIndex((l) => re.test(l));
    expect(line, `found on line ${line + 1}`).toBe(-1);
  });
});
