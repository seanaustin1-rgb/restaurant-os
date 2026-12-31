import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { loadPrintedMenu, menuStaff } from "@/lib/spirit-vault/printed-menu.server";
import { MenuPrintControls } from "@/components/spirit-vault/MenuPrintControls";

export const dynamic = "force-dynamic";

export default async function PrintedMenuPage({ searchParams }: { searchParams?: { restaurantId?: string } }) {
  const staff = await menuStaff(searchParams?.restaurantId);
  if (!staff) redirect("/sign-in");
  const menu = await loadPrintedMenu(prisma, staff.restaurantId);
  const blocked = !!menu.status.reviewFlights.length || !menu.snapshot.rows.length;
  return <main className="mx-auto max-w-5xl space-y-5 px-5 py-8">
    <nav className="flex flex-wrap gap-4 text-sm text-copper-soft">
      <Link href="/admin/spirit-vault">Spirit Vault admin</Link>
      <Link href="/admin/spirit-vault/flights">Bartender flights</Link>
    </nav>
    <div className="space-y-2">
      <h1 className="font-display text-2xl text-copper-soft">Print spirits menu</h1>
      <p className="text-sm text-muted">Current published, priced pours and available house flights. Unavailable items are omitted. Availability comes from the Vault’s recorded stock status.</p>
      {menu.status.reviewFlights.length > 0 && <div role="alert" className="rounded-lg border border-copper-dim p-3">
        <p>Review and re-save these house flights before printing. Their saved prices or serving sizes no longer match the current menu rule.</p>
        {menu.status.reviewFlights.map(id => <Link key={id} href={`/admin/spirit-vault/flights/${id}`} className="mt-2 block text-copper-soft underline">
          Review {menu.snapshot.rows.find(row => row.id === `flight:${id}`)?.name}
        </Link>)}
      </div>}
      {!menu.snapshot.rows.length && <p role="alert">No available, priced items to print. Check publication, prices and availability first.</p>}
    </div>
    <MenuPrintControls key={menu.signature} restaurantId={staff.restaurantId} signature={menu.signature} blocked={blocked} />
    {!blocked && <iframe title="Spirits menu preview" className="h-[80vh] w-full rounded-lg border border-line"
      src={`/admin/spirit-vault/menu/print?restaurantId=${encodeURIComponent(staff.restaurantId)}&version=${menu.signature}`} />}
  </main>;
}
