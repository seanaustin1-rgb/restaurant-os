import { readFileSync, writeFileSync } from "node:fs";
import { buildStaticGuestVault } from "../src/lib/spirit-vault/static-guest-build";

const target = process.argv[2];
if (!target) throw new Error("Usage: npx tsx scripts/build-spirit-vault-static.ts <new-output.html>");
const html = buildStaticGuestVault(
  readFileSync("docs/spirit-vault/spirit-vault-prototype.html", "utf8"),
  readFileSync("docs/spirit-vault/spirit-vault-data.js", "utf8"),
);
writeFileSync(target, html, { flag: "wx" });
