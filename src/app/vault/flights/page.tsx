import { GuestFlight } from "@/components/spirit-vault/GuestFlight";
import { listingToVaultRecord } from "@/lib/spirit-vault/vault-payload";
import {
  flightAvailable,
  itemEligibility,
  usablePour,
} from "@/lib/spirit-vault/availability";
import { ozLabel } from "@/lib/spirit-vault/flight-pricing";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { resolveVaultAccess } from "@/lib/spirit-vault/vault-access";
import { VaultGate } from "@/components/spirit-vault/VaultGate";

// Public index of published tasting flights for the configured venue.
export const dynamic = "force-dynamic";

const TENANT = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();

function money(
  v: { toString(): string } | number | string | null,
): string | null {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v.toString());
  if (!Number.isFinite(n)) return null;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(n);
}

export default async function GuestFlightsIndexPage({
  searchParams,
}: {
  searchParams?: { k?: string; gate?: string; start?: string };
}) {
  if (!TENANT) notFound();

  const { userId } = await auth();
  if (
    !(
      await resolveVaultAccess({
        restaurantId: TENANT,
        providedCode: searchParams?.k,
        clerkUserId: userId,
      })
    ).allowed
  ) {
    return <VaultGate expired={searchParams?.gate === "expired"} />;
  }

  const listings = await prisma.venueSpirit.findMany({
    where: {
      restaurantId: TENANT,
      publicationStatus: "PUBLISHED",
      recordStatus: "PUBLISHED",
    },
    include: {
      definition: true,
      offers: { orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }] },
    },
    orderBy: { slug: "asc" },
  });
  const bottles = listings
    .filter((l) => l.offers.some((o) => o.isPrimary && usablePour(o)))
    .map((listing) => {
      const menu = listing.offers.find((o) => o.isPrimary && usablePour(o))!;
      const r = listingToVaultRecord(listing);
      const proof =
        r.proofN != null ? String(r.proofN) + " proof" : String(r.proof || "");
      return {
        menu: {
          priceUsd: Number(menu.priceUsd),
          pourSizeOz: Number(menu.pourSizeOz),
        },
        slug: listing.slug,
        name: String(r.name),
        category: String(r.cat),
        style: String(r.style),
        proof,
        origin: listing.definition.country,
        itemNote: null,
        taste: null,
        topNotes: Array.isArray(r.topNotes)
          ? r.topNotes.filter(
              (n): n is string => typeof n === "string" && !/^pending/i.test(n),
            )
          : [],
      };
    });
  const candidates = await prisma.spiritFlight.findMany({
    where: { restaurantId: TENANT, status: "PUBLISHED" },
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      name: true,
      description: true,
      suggestedPriceUsd: true,
      items: { select: { ...itemEligibility, pourSizeOz: true } },
    },
  });

  const flights = candidates.filter((f) => flightAvailable(f.items));
  return (
    <main className="mx-auto min-h-screen max-w-xl bg-ink px-5 py-10 text-ink-text">
      <header className="border-b border-line/70 pb-6">
        <p className="text-[11px] uppercase tracking-[0.2em] text-muted">
          Spirit Vault
        </p>
        <h1 className="mt-2 font-display text-3xl text-copper-soft">
          Tasting Flights
        </h1>
        <p className="mt-3 text-sm text-muted">
          Explore the house selections or build your own flight.
        </p>
        <a
          href="#build"
          className="mt-4 inline-block rounded-lg bg-copper-soft px-4 py-3 font-semibold text-ink"
        >
          Build your own flight ↓
        </a>
      </header>

      {flights.length === 0 ? (
        <p className="mt-8 rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted">
          No house flights today. Choose your own lineup below.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {flights.map((flight) => {
            const price = money(flight.suggestedPriceUsd);
            return (
              <li key={flight.id}>
                <Link
                  href={`/vault/flights/${flight.id}`}
                  className="block rounded-lg border border-line bg-surface p-4 transition-colors hover:border-copper-dim"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-display text-lg text-ink-text">
                      {flight.name}
                    </h2>
                    {price && (
                      <span className="tnum shrink-0 text-sm text-copper-soft">
                        {price}
                      </span>
                    )}
                  </div>
                  {flight.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted">
                      {flight.description}
                    </p>
                  )}
                  <p className="mt-2 text-[11px] uppercase tracking-wider text-muted">
                    {flight.items.length} pours ·{" "}
                    {ozLabel(Number(flight.items[0].pourSizeOz))} each
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <GuestFlight bottles={bottles} start={searchParams?.start} />
      <footer className="mt-8 border-t border-line/70 pt-6 text-center">
        <Link
          href="/vault"
          className="text-sm text-copper-soft hover:text-copper"
        >
          ◈ Explore the full Spirit Vault
        </Link>
      </footer>
    </main>
  );
}
