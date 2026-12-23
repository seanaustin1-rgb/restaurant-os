import { createHash, randomBytes } from "node:crypto";
export const VISIT_COOKIE = "sv_visit";
export const VISIT_HOURS = 4;
export const visitAccountsEnabled = () => process.env.SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED === "true";
export const visitToken = () => randomBytes(32).toString("hex");
export function visitHash(token?: string | null) {
  return token && /^[a-f0-9]{64}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}
export type VisitActivity = { revealSeen?: true; views: { slug: string; name: string }[]; favorites: { slug: string; name: string }[];
  draft: { slugs: string[]; count: number } | null };
export function readVisitActivity(value: unknown): VisitActivity {
  const v = value as Partial<VisitActivity> | null;
  const bottles = (rows: unknown) => Array.isArray(rows) ? rows.filter(r => r && typeof r.slug === "string" && typeof r.name === "string").slice(0, 100) : [];
  const draft = v?.draft;
  return { ...(v?.revealSeen === true ? { revealSeen: true as const } : {}), views: bottles(v?.views), favorites: bottles(v?.favorites), draft: draft && Array.isArray(draft.slugs)
    && [2, 3, 4].includes(draft.count) && draft.slugs.length <= draft.count
    && draft.slugs.every(s => typeof s === "string" && /^[a-z0-9-]{1,160}$/.test(s))
    && new Set(draft.slugs).size === draft.slugs.length ? draft : null };
}
export function visitStillActive(visit: { expiresAt: Date; revokedAt: Date | null }, now = new Date()) {
  return !visit.revokedAt && visit.expiresAt > now;
}
