import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { venueDateKey } from "./day-code";
import { EXTEND_HOURS, VISIT_COOKIE, VISIT_HOURS, canExtendVisit, readVisitActivity, visitAccountsEnabled, visitHash, visitStillActive, visitToken } from "./visit";
export async function currentVisit(restaurantId: string, activeOnly = true, clerkUserId?: string | null) {
  if (!visitAccountsEnabled()) return null;
  const tokenHash = visitHash(cookies().get(VISIT_COOKIE)?.value);
  if (!tokenHash) return null;
  const visit = await prisma.vaultVisit.findUnique({ where: { restaurantId_tokenHash: { restaurantId, tokenHash } } });
  if (visit?.claimedAt && !visit.guestId) return null;
  if (visit?.guestId && (!clerkUserId || !await prisma.guestProfile.findFirst({ where: { id: visit.guestId, clerkUserId }, select: { id: true } }))) return null;
  return visit && !visit.revokedAt && (!activeOnly || visitStillActive(visit)) ? visit : null;
}
/**
 * Staff extension: one extra hour on today's visit at this venue, matched by the
 * code the guest shows. Works on a visit that just ran out (same venue day).
 */
export async function extendVisit(restaurantId: string, ref: string, actorUserId: string, now = new Date()): Promise<{ expiresAt: Date } | { error: string }> {
  const code = typeof ref === "string" ? ref.trim().replace(/\s+/g, "").toLowerCase() : "";
  if (!/^[a-z0-9]{6}$/.test(code)) return { error: "Enter the 6-character visit code from the guest's phone." };
  const matches = await prisma.vaultVisit.findMany({
    where: { restaurantId, dayKey: venueDateKey(now), revokedAt: null, id: { endsWith: code } },
    select: { id: true, startedAt: true, expiresAt: true, revokedAt: true }, take: 2,
  });
  if (matches.length !== 1) return { error: "No visit from today matches that code. Check the code on the guest's phone." };
  const visit = matches[0];
  if (!canExtendVisit(visit)) return { error: "This visit already has its extra hour." };
  const expiresAt = new Date(Math.max(visit.expiresAt.getTime(), now.getTime()) + EXTEND_HOURS * 3600000);
  // Conditional on the old expiry so a double tap can't add two hours.
  const updated = await prisma.vaultVisit.updateMany({ where: { id: visit.id, restaurantId, expiresAt: visit.expiresAt, revokedAt: null }, data: { expiresAt, extendedBy: actorUserId, extendedAt: now } });
  return updated.count ? { expiresAt } : { error: "This visit already has its extra hour." };
}

export async function startVisit(restaurantId: string, previousToken?: string, now = new Date(), guestId?: string) {
  const tokenHash = visitHash(previousToken);
  if (tokenHash) {
    const previous = await prisma.vaultVisit.findUnique({ where: { restaurantId_tokenHash: { restaurantId, tokenHash } } });
    if (previous && !(previous.claimedAt && !previous.guestId) && (!previous.guestId || previous.guestId === guestId)) {
      if (previous.revokedAt || (!visitStillActive(previous, now) && previous.dayKey === venueDateKey(now))) return null;
      if (visitStillActive(previous, now)) return { visit: previous, token: previousToken! };
    }
  }
  const token = visitToken();
  const visit = await prisma.vaultVisit.create({ data: { restaurantId, tokenHash: visitHash(token)!, dayKey: venueDateKey(now),
    startedAt: now, expiresAt: new Date(now.getTime() + VISIT_HOURS * 3600000), ...(guestId ? { guestId, claimedAt: now } : {}) } });
  return { visit, token };
}

export async function recordVisitActivity(restaurantId: string, visitId: string, input: unknown) {
  const v = input as { kind?: string; slug?: string; selected?: boolean; slugs?: string[]; count?: number };
  if (!v || !["view", "favorite", "draft"].includes(v.kind || "")) throw new Error("Invalid visit activity");
  const slugs = v.kind === "draft" ? v.slugs : [v.slug];
  if (!Array.isArray(slugs) || slugs.length > 4 || slugs.some(s => typeof s !== "string" || !/^[a-z0-9-]{1,160}$/.test(s))
    || new Set(slugs).size !== slugs.length || (v.kind === "draft" && (![2, 3, 4].includes(v.count || 0) || slugs.length > (v.count || 0)))
    || (v.kind !== "draft" && slugs.length !== 1) || (v.kind === "favorite" && typeof v.selected !== "boolean")) throw new Error("Invalid visit activity");
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await prisma.$transaction(async tx => {
      const visit = await tx.vaultVisit.findFirst({ where: { id: visitId, restaurantId, revokedAt: null, expiresAt: { gt: new Date() } } });
      if (!visit) throw new Error("Visit expired");
      const rows = await tx.venueSpirit.findMany({ where: { restaurantId, slug: { in: slugs as string[] }, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" },
        select: { slug: true, definition: { select: { displayName: true, brand: true, expression: true } } } });
      if (rows.length !== slugs.length) throw new Error("Bottle unavailable");
      const activity = readVisitActivity(visit.activity);
      const bottle = rows[0] ? { slug: rows[0].slug, name: rows[0].definition.displayName || [rows[0].definition.brand, rows[0].definition.expression].filter(Boolean).join(" ") } : null;
      if (v.kind === "view" && bottle) activity.views = [...activity.views.filter(b => b.slug !== bottle.slug), bottle].slice(-100);
      if (v.kind === "favorite" && bottle) activity.favorites = [...activity.favorites.filter(b => b.slug !== bottle.slug), ...(v.selected ? [bottle] : [])].slice(-100);
      if (v.kind === "draft") activity.draft = { slugs: slugs as string[], count: v.count! };
      await tx.vaultVisit.update({ where: { id: visit.id }, data: { activity: activity as unknown as Prisma.InputJsonValue } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
    catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue; throw error; }
  }
}
