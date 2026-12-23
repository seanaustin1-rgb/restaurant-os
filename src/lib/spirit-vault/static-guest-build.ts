import { runInNewContext } from "node:vm";

const dataTag = '<script src="spirit-vault-data.js"></script>';
const privateKeys = new Set(["toastItemGuid", "priceProvenance", "sourcingLimitations", "verificationStatus"]);
type GuestRecord = { id?: string; recordStatus?: string; publicationStatus?: string; paths?: Record<string, { ref?: string }[]> };

export function buildStaticGuestVault(template: string, source: string): string {
  const start = template.indexOf("<script>", template.indexOf(dataTag)) + "<script>".length;
  const end = template.indexOf("const REVIEW_MODE", start);
  if (!template.includes(dataTag) || start < "<script>".length || end < start) throw new Error("Vault engine markers changed");
  const guestText = template.match(/^function guestText\(v\)\{[\s\S]*?^\}/m)?.[0];
  if (!guestText) throw new Error("Vault guest text helper changed");
  const context = { window: {} };
  const records = runInNewContext(source + "\n" + template.slice(start, end) + "\n" + guestText +
    "\nwindow.SPIRIT_VAULT_DATA({ makeBatchSpirit })", context, { timeout: 3000 }) as GuestRecord[];
  const published = records.filter(row => row.recordStatus === "published" && row.publicationStatus === "published");
  if (!published.length) throw new Error("No published Vault records");
  const ids = new Set(published.map(row => row.id));
  for (const row of published) {
    for (const [kind, paths] of Object.entries(row.paths ?? {})) {
      row.paths![kind] = paths.filter(path => !path.ref || ids.has(path.ref));
    }
  }
  const json = JSON.stringify(published, (key, value) => privateKeys.has(key) ? undefined : Array.isArray(value) && key === "coversFields"
    ? value.filter(field => !privateKeys.has(field)) : value)
    .replace(/</g, "\\u003c");
  const script = '<script id="vault-public-data">window.SPIRIT_VAULT_HOSTED_PAYLOAD = true; window.SPIRIT_VAULT_DATA = () => ' +
    json + ';</script>';
  const engine = template
    .replace(/function makeBatchSpirit\(config\)\{[\s\S]*?(?=function normalizeSpiritRecord)/, "")
    .replace(/    if\(!hosted && !VERIFICATION_STATUSES[^\n]*\n[^\n]*\n    \}\n/, "")
    .replace(/    if\(!hosted && spirit\.commerce\.pourPriceUsd[^\n]*priceProvenance[^\n]*\n[^\n]*\n    \}\n/, "")
    .replace(/^.*(?:toastItemGuid|sourcingLimitations|verificationStatus|priceProvenance).*\n/gm, line =>
      line.includes("'paths','commerce'") ? line.replace("'verificationStatus',", "") : "")
    .replace("window.SPIRIT_VAULT_DATA({ makeBatchSpirit })", "window.SPIRIT_VAULT_DATA()");
  return engine.replace(dataTag, () => script);
}
