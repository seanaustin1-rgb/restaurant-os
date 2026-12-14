import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { bottleFromListing, type GuestBottle } from "./flight-bottle";
import { FLIGHT_PRICING_FORMULA_VERSION, menuFlight } from "./flight-pricing";
import { venueTimeZone } from "./day-code";

export type QueueSnapshot = { version: 1; name: string; venueName: string; total: number; formulaVersion: string; pours: GuestBottle[] };
export class QueueError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function queueInput(value: unknown) {
  const v = value as { slugs?: unknown; requestKey?: unknown; expectedTotal?: unknown };
  if (!v || !Array.isArray(v.slugs) || v.slugs.length < 2 || v.slugs.length > 4
    || v.slugs.some(s => typeof s !== "string" || !/^[a-z0-9-]{1,160}$/.test(s))
    || new Set(v.slugs).size !== v.slugs.length
    || typeof v.requestKey !== "string" || !/^[a-f0-9-]{36}$/i.test(v.requestKey)
    || typeof v.expectedTotal !== "number" || !Number.isFinite(v.expectedTotal) || v.expectedTotal <= 0)
    throw new QueueError("Choose two to four different pours and review the price before sending.");
  return { slugs: v.slugs as string[], requestKey: v.requestKey, expectedTotal: v.expectedTotal };
}
export function readQueueSnapshot(value: unknown): QueueSnapshot {
  const v = value as QueueSnapshot;
  if (!v || v.version !== 1 || typeof v.name !== "string" || typeof v.venueName !== "string"
    || !Number.isFinite(v.total) || !Array.isArray(v.pours) || v.pours.length < 2 || v.pours.length > 4
    || v.pours.some(p => !p || typeof p.name !== "string" || typeof p.slug !== "string" || !Array.isArray(p.topNotes)))
    throw new Error("Invalid stored flight request");
  return v;
}

export async function submitGuestFlight(restaurantId: string, value: unknown, address: string) {
  const input = queueInput(value);
  const selectionHash = createHash("sha256").update(JSON.stringify([input.slugs, input.expectedTotal])).digest("hex");
  // Daily, venue-specific hash: no raw IP, guest name, email, or daily access code is stored.
  const rateKey = createHash("sha256").update([restaurantId, new Date().toISOString().slice(0, 10), address,
    process.env.SPIRIT_VAULT_DAY_SECRET || "local-queue"].join(":" )).digest("hex");
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(async tx => {
        const previous = await tx.guestFlightRequest.findUnique({
          where: { restaurantId_requestKey: { restaurantId, requestKey: input.requestKey } },
        });
        if (previous) {
          if (previous.selectionHash !== selectionHash || previous.status === "CANCELLED") throw new QueueError("This request changed or was cancelled. Build and send a new flight.", 409);
          return { reference: previous.reference, total: readQueueSnapshot(previous.snapshot).total };
        }
        if (await tx.guestFlightRequest.count({ where: { restaurantId, rateKey, createdAt: { gte: new Date(Date.now() - 60000) } } }) >= 5)
          throw new QueueError("Please wait a minute before sending another flight.", 429);
        const listings = await tx.venueSpirit.findMany({
          where: { restaurantId, slug: { in: input.slugs }, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" },
          include: { definition: true, offers: { orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }, { id: "asc" }] } },
        });
        const bySlug = new Map(listings.map(l => [l.slug, bottleFromListing(l)]));
        const pours = input.slugs.map(slug => bySlug.get(slug));
        if (pours.some(p => !p)) throw new QueueError("One of these pours is no longer available. Update your lineup before sending.", 409);
        const bottles = pours as GuestBottle[];
        const total = menuFlight(bottles.map(b => b.menu)).total;
        if (total !== input.expectedTotal) throw new QueueError(`The current total is $${total.toFixed(2)}. Reload to review the updated menu before sending.`, 409);
        const restaurant = await tx.restaurant.findUniqueOrThrow({ where: { id: restaurantId }, select: { name: true } });
        const reference = randomBytes(4).toString("hex").toUpperCase();
        const snapshot: QueueSnapshot = { version: 1, name: `Flight ${reference}`, venueName: restaurant.name,
          total, formulaVersion: FLIGHT_PRICING_FORMULA_VERSION, pours: bottles };
        await tx.guestFlightRequest.create({ data: { restaurantId, reference, requestKey: input.requestKey, selectionHash, rateKey,
          snapshot: snapshot as unknown as Prisma.InputJsonValue } });
        return { reference, total };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code) && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error("Queue unavailable");
}

export async function loadFlightQueue(restaurantId: string) {
  const [pending, rows] = await Promise.all([
    prisma.guestFlightRequest.count({ where: { restaurantId, status: "PENDING" } }),
    prisma.guestFlightRequest.findMany({ where: { restaurantId, status: "PENDING" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 100 }),
  ]);
  return { pending, entries: rows.map(row => {
    const snapshot = readQueueSnapshot(row.snapshot);
    // Send the display label with the DTO so server/client locale or timezone
    // differences cannot break hydration and delay the live queue subscription.
    const receivedAtLabel = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: venueTimeZone() }).format(row.createdAt);
    return { id: row.id, reference: row.reference, createdAt: row.createdAt.toISOString(), receivedAtLabel, total: snapshot.total,
      pours: snapshot.pours.map(p => p.name) };
  }) };
}

// Never silently print an obsolete quote or substitute an unavailable pour.
export async function assertQueueReady(restaurantId: string, snapshot: QueueSnapshot,
  db: Pick<Prisma.TransactionClient, "venueSpirit"> = prisma) {
  const rows = await db.venueSpirit.findMany({
    where: { restaurantId, slug: { in: snapshot.pours.map(p => p.slug) }, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" },
    include: { definition: true, offers: { orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }, { id: "asc" }] } },
  });
  const current = new Map(rows.map(l => [l.slug, bottleFromListing(l)]));
  if (snapshot.formulaVersion !== FLIGHT_PRICING_FORMULA_VERSION || snapshot.pours.some(p => {
    const b = current.get(p.slug);
    return !b || b.menu.priceUsd !== p.menu.priceUsd || b.menu.pourSizeOz !== p.menu.pourSizeOz;
  })) throw new QueueError("Prices or availability changed. Ask the guest to review and send a new flight before printing.", 409);
}
