import Link from "next/link";
import { auth, currentUser } from "@clerk/nextjs/server";
import { UserProfile } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { currentVisit } from "@/lib/spirit-vault/visit.server";
import { readVisitActivity, visitAccountsEnabled } from "@/lib/spirit-vault/visit";
import { readQueueSnapshot } from "@/lib/spirit-vault/flight-queue.server";
import { venueDateKey } from "@/lib/spirit-vault/day-code";
import { VisitAccount } from "@/components/spirit-vault/VisitAccount";
export const dynamic = "force-dynamic";
export default async function AccountPage({ searchParams }: { searchParams?: { page?: string } }) {
  if (!visitAccountsEnabled()) return <main className="mx-auto max-w-lg p-6"><h1>Visit accounts are coming soon</h1><Link href="/vault">Return to the Vault</Link></main>;
  const { userId } = await auth(); if (!userId) redirect("/vault/join");
  const user = await currentUser();
  if (!user || user.primaryEmailAddress?.verification?.status !== "verified") return <main className="mx-auto max-w-3xl p-6"><h1 className="mb-5 text-2xl">Confirm your email to save your visit</h1><UserProfile routing="hash" /></main>;
  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim(); if (!restaurantId) return <p>Vault unavailable.</p>;
  const guest = await prisma.guestProfile.findUnique({ where: { clerkUserId: userId }, include: { vaultPreferences: { where: { restaurantId } } } });
  const preference = guest?.vaultPreferences[0];
  const verifiedEmail = user.primaryEmailAddress.emailAddress;
  const activeConsent = preference && await prisma.vaultGuestEmailConsent.findFirst({
    where: { restaurantId, guestId: preference.guestId, email: verifiedEmail, withdrawnAt: null },
    select: { email: true },
  });
  const requestedPage = Number(searchParams?.page || 0);
  const page = Number.isInteger(requestedPage) && requestedPage >= 0 && requestedPage <= 10000 ? requestedPage : 0;
  const rows = guest ? await prisma.vaultVisit.findMany({ where: { restaurantId, guestId: guest.id }, orderBy: [{ startedAt: "desc" }, { id: "desc" }], skip: page * 50, take: 51,
    include: { flights: { orderBy: { createdAt: "asc" }, select: { reference: true, status: true, snapshot: true } } } }) : [];
  const visit = await currentVisit(restaurantId, false, userId);
  return <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
    <p className="text-sm uppercase tracking-widest text-copper-soft">Spirit Vault</p><h1 className="font-display text-3xl">Your tasting history</h1>
    <p className="text-sm text-muted">Saved visits remain available after your four-hour restaurant access ends. Signing up never restarts that timer.</p>
    <VisitAccount key={verifiedEmail} registered={!!preference} displayName={guest?.displayName || ""} marketingOptIn={!!activeConsent} verifiedEmail={verifiedEmail}
      showNameOnFlights={preference?.showNameOnFlights || false} hasCurrentVisit={!!visit}
      visits={rows.slice(0, 50).map(row => ({ id: row.id, date: venueDateKey(row.startedAt), activity: readVisitActivity(row.activity),
        flights: row.flights.map(flight => ({ reference: flight.reference, status: flight.status, snapshot: readQueueSnapshot(flight.snapshot) })) }))} />
    <nav className="flex gap-5">{page > 0 && <Link className="py-3 text-copper-soft underline" href={`/vault/account?page=${page - 1}`}>Newer visits</Link>}
      {rows.length > 50 && <Link className="py-3 text-copper-soft underline" href={`/vault/account?page=${page + 1}`}>Older visits</Link>}</nav>
    <Link className="inline-block py-3 text-copper-soft underline" href="/vault">Return to the Vault</Link>
    <Link className="ml-4 inline-block py-3 text-muted underline" href="/vault/join?membership=1">Have a paid membership code?</Link>
  </main>;
}
