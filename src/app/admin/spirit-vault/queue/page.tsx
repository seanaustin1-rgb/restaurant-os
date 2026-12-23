import Link from "next/link";
import { SignOutButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { barStaff } from "@/lib/spirit-vault/printed-menu.server";
import { loadFlightQueue } from "@/lib/spirit-vault/flight-queue.server";
import { FlightQueue } from "@/components/spirit-vault/FlightQueue";

export const dynamic = "force-dynamic";
export default async function FlightQueuePage({ searchParams }: { searchParams?: { restaurantId?: string } }) {
  const staff = await barStaff(searchParams?.restaurantId);
  if (!staff) redirect("/sign-in");
  let initial = null;
  try { initial = await loadFlightQueue(staff.restaurantId); } catch { /* Client retries; never claim an unavailable queue is empty. */ }
  return <main className="mx-auto max-w-3xl space-y-5 px-5 py-8">
    <nav className="flex items-center justify-between text-sm">
      <Link className="text-copper-soft" href="/admin/spirit-vault/today">Today's Vault QR</Link>
      <SignOutButton><button className="min-h-[44px] px-3 text-copper-soft">Sign out</button></SignOutButton>
    </nav>
    <h1 className="font-display text-3xl text-copper-soft">Flights to print</h1>
    <p className="text-sm text-muted">Match the flight code shown by the guest or server. Confirm availability before preparing. Printing does not place a POS order.</p>
    <FlightQueue restaurantId={staff.restaurantId} initial={initial} />
  </main>;
}
