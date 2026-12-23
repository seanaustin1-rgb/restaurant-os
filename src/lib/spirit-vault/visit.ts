import { createHash, randomBytes } from "node:crypto";
export const VISIT_COOKIE = "sv_visit";
export const VISIT_HOURS = 4;
/** Staff can add one extra hour to a visit (Sean, Dec 20). */
export const EXTEND_HOURS = 1;
/** Short code a guest shows the bartender to extend a visit. Not a credential. */
export function visitRef(id: string): string {
  const suffix = id.slice(-6).toUpperCase();
  return suffix.length === 6 ? suffix.slice(0, 3) + " " + suffix.slice(3) : suffix;
}
/** A visit may be extended once: its window is still the original four hours. */
export function canExtendVisit(v: { startedAt: Date; expiresAt: Date; revokedAt: Date | null }) {
  return !v.revokedAt && v.expiresAt.getTime() - v.startedAt.getTime() <= VISIT_HOURS * 3600000 + 60000;
}
export const visitAccountsEnabled = () => process.env.SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED === "true";
export const visitToken = () => randomBytes(32).toString("hex");
export function visitHash(token?: string | null) {
  return token && /^[a-f0-9]{64}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}
export type VisitActivity = { views: { slug: string; name: string }[]; favorites: { slug: string; name: string }[];
  draft: { slugs: string[]; count: number } | null };
export function readVisitActivity(value: unknown): VisitActivity {
  const v = value as Partial<VisitActivity> | null;
  const bottles = (rows: unknown) => Array.isArray(rows) ? rows.filter(r => r && typeof r.slug === "string" && typeof r.name === "string").slice(0, 100) : [];
  const draft = v?.draft;
  return { views: bottles(v?.views), favorites: bottles(v?.favorites), draft: draft && Array.isArray(draft.slugs)
    && [2, 3, 4].includes(draft.count) && draft.slugs.length <= draft.count
    && draft.slugs.every(s => typeof s === "string" && /^[a-z0-9-]{1,160}$/.test(s))
    && new Set(draft.slugs).size === draft.slugs.length ? draft : null };
}
export function visitStillActive(visit: { expiresAt: Date; revokedAt: Date | null }, now = new Date()) {
  return !visit.revokedAt && visit.expiresAt > now;
}
