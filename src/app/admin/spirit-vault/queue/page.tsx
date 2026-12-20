import Link from "next/link";
import { redirect } from "next/navigation";
import { menuStaff } from "@/lib/spirit-vault/printed-menu.server";
import { loadFlightQueue } from "@/lib/spirit-vault/flight-queue.server";
import { FlightQueue } from "@/components/spirit-vault/FlightQueue";
import { ExtendVisitForm } from "@/components/spirit-vault/ExtendVisitForm";
import { visitAccountsEnabled } from "@/lib/spirit-vault/visit";

export const dynamic = "force-dynamic";
export default async function FlightQueuePage({ searchParams }: { searchParams?: { restaurantId?: string } }) {
  const staff = await menuStaff(searchParams?.restaurantId);
  if (!staff) redirect("/sign-in");
  let initial = null;
  try { initial = await loadFlightQueue(staff.restaurantId); } catch { /* Client retries; never claim an unavailable queue is empty. */ }
  return <main className="mx-auto max-w-3xl space-y-5 px-5 py-8">
    <Link className="text-sm text-copper-soft" href="/admin/spirit-vault/flights">Back to bartender flights</Link>
    <h1 className="font-display text-3xl text-copper-soft">Flights to print</h1>
    <p className="text-sm text-muted">Match the flight code shown by the guest or server. Confirm availability before preparing. Printing does not place a POS order.</p>
    <FlightQueue restaurantId={staff.restaurantId} initial={initial} />
    {visitAccountsEnabled() && <ExtendVisitForm restaurantId={staff.restaurantId} />}
  </main>;
}
