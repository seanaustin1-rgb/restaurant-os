import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { loadPrintedMenu, menuStaff } from "@/lib/spirit-vault/printed-menu.server";
import { MenuPrintControls } from "@/components/spirit-vault/MenuPrintControls";

export const dynamic = "force-dynamic";
const money = (price: number) => `$${price.toFixed(2)}`;

export default async function PrintedMenuPage({ searchParams }: { searchParams?: { restaurantId?: string } }) {
  const staff = await menuStaff(searchParams?.restaurantId);
  if (!staff) redirect("/sign-in");
  const menu = await loadPrintedMenu(prisma, staff.restaurantId);
  const groups = new Map<string, typeof menu.snapshot.rows>();
  for (const row of menu.snapshot.rows) groups.set(row.category, [...(groups.get(row.category) ?? []), row]);
  const blocked = !!menu.status.reviewFlights.length || !menu.snapshot.rows.length;
  return <main className="menu-workspace mx-auto max-w-5xl space-y-5 px-5 py-8">
    <style>{`
      .printed-vault-menu{background:#fffaf0;color:#251b14;padding:32px;font:11pt Georgia,serif}
      .printed-vault-menu h1{font-size:26pt;margin:0}.printed-vault-menu header{border-bottom:2px solid #9a7138;padding-bottom:14px;margin-bottom:18px}
      .printed-menu-columns{columns:2;column-gap:28px}.printed-menu-category{font:bold 13pt Georgia,serif;border-bottom:1px solid #bda783;margin:16px 0 8px;break-after:avoid}
      .printed-menu-row{break-inside:avoid;padding:7px 0;overflow-wrap:anywhere}.printed-menu-row h3{font-weight:bold;line-height:1.3;margin:0}
      .printed-menu-row small{display:block;font:9pt/1.35 system-ui;color:#594a3d}.printed-menu-price{float:right;margin-left:10px;white-space:nowrap}
      .printed-vault-menu footer{border-top:1px solid #bda783;margin-top:20px;padding-top:8px;font:9pt system-ui}
      @page{size:letter portrait;margin:.5in}
      @media print{html,body{background:white!important;color:#251b14!important}.menu-workspace{max-width:none!important;padding:0!important;margin:0!important}
        body *{visibility:hidden}.printed-vault-menu,.printed-vault-menu *{visibility:visible}.printed-vault-menu{position:absolute;left:0;top:0;width:100%;padding:0;background:white}
        .menu-no-print,.menu-print-controls{display:none!important}.printed-menu-category{break-after:avoid}}
      @media screen and (max-width:600px){.printed-menu-columns{columns:1}.printed-vault-menu{padding:18px}}
    `}</style>
    <nav className="menu-no-print flex flex-wrap gap-4 text-sm text-copper-soft">
      <Link href="/admin/spirit-vault">Spirit Vault admin</Link>
      <Link href="/admin/spirit-vault/flights">Bartender flights</Link>
    </nav>
    <div className="menu-no-print space-y-2">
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
    <article className="printed-vault-menu">
      <header><div>{menu.snapshot.venue}</div><h1>Spirits &amp; tasting flights</h1><small>Spirit Vault · Menu version {menu.signature.slice(0, 8)}</small></header>
      <div className="printed-menu-columns">{[...groups].map(([category, rows]) => <section key={category}>
        <h2 className="printed-menu-category">{category}</h2>
        {rows.map(row => <div key={row.id} className="printed-menu-row">
          <h3><span className="printed-menu-price">{money(row.price)}</span>{row.name}</h3>
          <small>{row.serving}</small>
          {row.description && <small>{row.description}</small>}
          {row.pours.length > 0 && <small>{row.pours.join(" · ")}</small>}
          {row.availability && <small>{row.availability}</small>}
        </div>)}
      </section>)}</div>
      <footer>Ask your bartender about availability. Flight prices include the tasting experience.</footer>
    </article>
  </main>;
}
