import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { guestNetworkAllowed } from "./guest-networks";
import { venueDateKey } from "./day-code";
import { VISIT_COOKIE, VISIT_HOURS, readVisitActivity, visitAccountsEnabled, visitHash, visitStillActive, visitToken } from "./visit";
export async function currentVisit(restaurantId: string, activeOnly = true, clerkUserId?: string | null) {
  if (!visitAccountsEnabled()) return null;
  const tokenHash = visitHash(cookies().get(VISIT_COOKIE)?.value);
  if (!tokenHash) return null;
  const visit = await prisma.vaultVisit.findUnique({ where: { restaurantId_tokenHash: { restaurantId, tokenHash } } });
  if (visit?.claimedAt && !visit.guestId) return null;
  if (visit?.accountDayKey && visit.accountDayKey !== clerkUserId) return null;
  if (visit?.guestId && (!clerkUserId || !await prisma.guestProfile.findFirst({ where: { id: visit.guestId, clerkUserId }, select: { id: true } }))) return null;
  return visit && !visit.revokedAt && (!activeOnly || visitStillActive(visit)) ? visit : null;
}
export async function isVaultGuestNetwork(restaurantId: string, address: string | null): Promise<boolean> {
  if (!address) return false;
  const config = await prisma.moduleConfig.findUnique({
    where: { restaurantId_moduleKey: { restaurantId, moduleKey: "spiritVaultGuestNetworks" } },
    select: { settings: true },
  });
  const settings = config?.settings as { spiritVaultGuestNetworks?: unknown } | null;
  return guestNetworkAllowed(address, settings?.spiritVaultGuestNetworks);
}

export async function startVisit(restaurantId: string, previousToken: string | undefined, now: Date,
  guestId: string | undefined, entry: { userId?: string; address: string | null; ipHash: string; guestNetwork?: boolean; deviceDay?: string }) {
  const dayKey = venueDateKey(now);
  const tokenHash = visitHash(previousToken);
  if (tokenHash) {
    const previous = await prisma.vaultVisit.findUnique({ where: { restaurantId_tokenHash: { restaurantId, tokenHash } } });
    if (previous && !(previous.claimedAt && !previous.guestId) &&
        (!previous.accountDayKey || previous.accountDayKey === entry.userId) &&
        (!previous.guestId || previous.guestId === guestId)) {
      if (previous.revokedAt || (!visitStillActive(previous, now) && previous.dayKey === dayKey)) return null;
      if (visitStillActive(previous, now)) {
        if (entry.userId && previous.dayKey === dayKey && !previous.accountDayKey) {
          try {
            const bound = await prisma.vaultVisit.updateMany({
              where: { id: previous.id, restaurantId, accountDayKey: null },
              data: { accountDayKey: entry.userId },
            });
            if (!bound.count) return null;
          } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
            throw error;
          }
        }
        return { visit: previous, token: previousToken! };
      }
    }
  }
  if (entry.deviceDay === dayKey || !entry.address) return null;
  if (guestId && await prisma.vaultVisit.findFirst({ where: { restaurantId, guestId, dayKey }, select: { id: true } })) return null;
  const exempt = entry.guestNetwork ?? await isVaultGuestNetwork(restaurantId, entry.address);
  const token = visitToken();
  const data = {
    restaurantId, dayKey, tokenHash: visitHash(token)!,
    accountDayKey: entry.userId,
    outsideIpHash: exempt ? null : entry.ipHash,
    startedAt: now, expiresAt: new Date(now.getTime() + VISIT_HOURS * 3600000),
    ...(guestId ? { guestId, claimedAt: now } : {}),
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      // Serializable isolation prevents the count and insert racing at the limit.
      const visit = exempt ? await prisma.vaultVisit.create({ data }) : await prisma.$transaction(async tx => {
        const count = await tx.vaultVisit.count({ where: { restaurantId, dayKey, outsideIpHash: entry.ipHash } });
        return count >= 10 ? null : tx.vaultVisit.create({ data });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return visit ? { visit, token } : null;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
      if (error.code === "P2002") return null;
      if (error.code !== "P2034" || attempt === 4) throw error;
    }
  }
  return null;
}

export async function recordVisitActivity(restaurantId: string, visitId: string, input: unknown) {
  const v = input as { kind?: string; slug?: string; selected?: boolean; slugs?: string[]; count?: number };
  if (!v || !["view", "favorite", "draft", "reveal"].includes(v.kind || "")) throw new Error("Invalid visit activity");
  const slugs = v.kind === "reveal" ? [] : v.kind === "draft" ? v.slugs : [v.slug];
  if (!Array.isArray(slugs) || slugs.length > 4 || slugs.some(s => typeof s !== "string" || !/^[a-z0-9-]{1,160}$/.test(s))
    || new Set(slugs).size !== slugs.length || (v.kind === "draft" && (![2, 3, 4].includes(v.count || 0) || slugs.length > (v.count || 0)))
    || (v.kind !== "draft" && v.kind !== "reveal" && slugs.length !== 1) || (v.kind === "favorite" && typeof v.selected !== "boolean")) throw new Error("Invalid visit activity");
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await prisma.$transaction(async tx => {
      const visit = await tx.vaultVisit.findFirst({ where: { id: visitId, restaurantId, revokedAt: null, expiresAt: { gt: new Date() } } });
      if (!visit) throw new Error("Visit expired");
      const rows = slugs.length ? await tx.venueSpirit.findMany({ where: { restaurantId, slug: { in: slugs as string[] }, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" },
        select: { slug: true, definition: { select: { displayName: true, brand: true, expression: true } } } }) : [];
      if (rows.length !== slugs.length) throw new Error("Bottle unavailable");
      const activity = readVisitActivity(visit.activity);
      if (v.kind === "reveal") activity.revealSeen = true;
      const bottle = rows[0] ? { slug: rows[0].slug, name: rows[0].definition.displayName || [rows[0].definition.brand, rows[0].definition.expression].filter(Boolean).join(" ") } : null;
      if (v.kind === "view" && bottle) activity.views = [...activity.views.filter(b => b.slug !== bottle.slug), bottle].slice(-100);
      if (v.kind === "favorite" && bottle) activity.favorites = [...activity.favorites.filter(b => b.slug !== bottle.slug), ...(v.selected ? [bottle] : [])].slice(-100);
      if (v.kind === "draft") activity.draft = { slugs: slugs as string[], count: v.count! };
      await tx.vaultVisit.update({ where: { id: visit.id }, data: { activity: activity as unknown as Prisma.InputJsonValue } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
    catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue; throw error; }
  }
}
