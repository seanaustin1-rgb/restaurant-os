import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { bottleFromListing, type GuestBottle } from "./flight-bottle";
import { FLIGHT_PRICING_FORMULA_VERSION, menuFlight } from "./flight-pricing";
import { venueTimeZone } from "./day-code";
import { localDayBounds } from "@/lib/financial-ledger/clean-day";
import { venueDateKey } from "./day-code";

export type QueueSnapshot = { version: 1; name: string; venueName: string; total: number; formulaVersion: string; pours: GuestBottle[]; guestName?: string };
export class QueueError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
// Keep the already-deployed queue usable before the optional visit migration.
// Default Prisma reads/RETURNING would otherwise request the new visitId column.
const queueFields = { id: true, reference: true, status: true, createdAt: true, updatedAt: true, printedAt: true, snapshot: true } as const;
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

export async function submitGuestFlight(restaurantId: string, value: unknown, address: string, options: { visitId?: string } = {}) {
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
          select: { selectionHash: true, status: true, reference: true, snapshot: true },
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
        const visit = options.visitId ? await tx.vaultVisit.findFirst({ where: { id: options.visitId, restaurantId, revokedAt: null, expiresAt: { gt: new Date() } },
          include: { guest: { include: { vaultPreferences: { where: { restaurantId, showNameOnFlights: true } } } } } }) : null;
        if (options.visitId && !visit) throw new QueueError("Your visit has expired. Please check access before sending.", 403);
        const guestName = visit?.guest?.vaultPreferences.length ? visit.guest.displayName?.trim() : null;
        const reference = randomBytes(4).toString("hex").toUpperCase();
        const snapshot: QueueSnapshot = { version: 1, name: guestName ? `${guestName}'s tasting flight · ${reference}` : `Flight ${reference}`, venueName: restaurant.name,
          total, formulaVersion: FLIGHT_PRICING_FORMULA_VERSION, pours: bottles, ...(guestName ? { guestName } : {}) };
        await tx.guestFlightRequest.create({ data: { restaurantId, reference, requestKey: input.requestKey, selectionHash, rateKey,
          snapshot: snapshot as unknown as Prisma.InputJsonValue, ...(visit ? { visitId: visit.id } : {}) }, select: { id: true } });
        return { reference, total };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code) && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error("Queue unavailable");
}

type QueueRow = { id: string; reference: string; status: string; createdAt: Date; updatedAt: Date; printedAt: Date | null; snapshot: unknown };
function queueEntry(row: QueueRow, today: Date) {
  const snapshot = readQueueSnapshot(row.snapshot);
  const tz = venueTimeZone();
  const time = (at: Date) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(at);
  const handled = row.status === "PRINTED" ? row.printedAt : row.status === "CANCELLED" ? row.updatedAt : null;
  return { id: row.id, reference: row.reference, status: row.status, createdAt: row.createdAt.toISOString(),
    receivedAtLabel: time(row.createdAt), receivedDate: venueDateKey(row.createdAt, tz),
    carriedOver: row.status === "PENDING" && row.createdAt < today,
    handledAtLabel: handled ? `${venueDateKey(handled, tz)} · ${time(handled)}` : null,
    total: snapshot.total, pours: snapshot.pours.map(p => p.name), ...(snapshot.guestName ? { guestName: snapshot.guestName } : {}) };
}

export async function loadFlightQueue(restaurantId: string, now = new Date()) {
  const today = localDayBounds(now, venueTimeZone()).start;
  const [pending, rows, completed] = await Promise.all([
    prisma.guestFlightRequest.count({ where: { restaurantId, status: "PENDING" } }),
    prisma.guestFlightRequest.findMany({ where: { restaurantId, status: "PENDING" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 100, select: queueFields }),
    prisma.guestFlightRequest.findMany({ where: { restaurantId, status: { in: ["PRINTED", "CANCELLED"] }, updatedAt: { gte: today } },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: 100, select: queueFields }),
  ]);
  return { pending, entries: rows.map(row => queueEntry(row, today)), completed: completed.map(row => queueEntry(row, today)) };
}

export async function loadFlightHistory(restaurantId: string, input: { code?: string; date?: string; page?: string }, now = new Date()) {
  const code = (input.code || "").trim().toUpperCase();
  const date = input.date || "";
  const page = Number(input.page || 0);
  if (!/^[A-F0-9]{0,8}$/.test(code) || !Number.isInteger(page) || page < 0 || page > 10000
    || (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date + "T12:00:00Z"))
      || new Date(date + "T12:00:00Z").toISOString().slice(0, 10) !== date)))
    throw new QueueError("Choose a valid date or flight code.");
  const since = new Date(now); since.setUTCFullYear(since.getUTCFullYear() - 1);
  let start = since;
  let end = now;
  if (date) {
    const guess = new Date(date + "T12:00:00Z");
    const local = localDayBounds(guess, venueTimeZone());
    // Reuse the existing DST-safe calendar helper, correcting noon's date in
    // timezones where UTC noon lands on the following local day.
    guess.setTime(guess.getTime() + Date.parse(date) - Date.parse(local.date));
    start = localDayBounds(guess, venueTimeZone()).start;
    end = localDayBounds(new Date(start.getTime() + 36 * 3600000), venueTimeZone()).start;
    if (start < since) start = since;
    if (end > now) end = now;
  }
  const rows = await prisma.guestFlightRequest.findMany({ where: { restaurantId, status: { in: ["PRINTED", "CANCELLED"] },
    updatedAt: { gte: start, lt: end }, ...(code ? { reference: { contains: code } } : {}) },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: page * 50, take: 51, select: queueFields });
  return { entries: rows.slice(0, 50).map(row => queueEntry(row, localDayBounds(now, venueTimeZone()).start)),
    page, hasMore: rows.length > 50 };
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
