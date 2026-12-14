import { menuStaff } from "@/lib/spirit-vault/printed-menu.server";
import { prisma } from "@/lib/prisma";
import { visitAccountsEnabled } from "@/lib/spirit-vault/visit";
export const dynamic = "force-dynamic";
const cell = (value: string) => `"${(/^\s*[=+\-@]|^[\t\r]/.test(value) ? "'" : "") + value.replaceAll('"', '""')}"`;
export async function GET(request: Request) {
  if (!visitAccountsEnabled()) return new Response("Visit accounts are not enabled", { status: 404 });
  const url = new URL(request.url); const staff = await menuStaff(url.searchParams.get("restaurantId") || undefined);
  if (!staff) return new Response("Forbidden", { status: 403 });
  if (!["subscribers", "withdrawn"].includes(url.searchParams.get("list") || "")) {
    const tenant = encodeURIComponent(staff.restaurantId);
    return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Spirit Vault email audience</title>
      <style>body{margin:40px auto;padding:0 20px;max-width:720px;background:#0b0d0b;color:#e6e8e4;font:16px/1.5 system-ui}a{color:#d9a35e;display:inline-block;padding:12px 0}li{margin:12px 0}</style>
      <a href="/admin/spirit-vault">Back to Spirit Vault</a><h1>Visit email audience</h1><p>These lists contain this restaurant's verified-email accounts and explicit email-club choices.</p>
      <ol><li><a href="?list=subscribers&restaurantId=${tenant}">Download subscribers CSV</a> for the Spirit Vault list in Toast Email Marketing.</li>
      <li><a href="?list=withdrawn&restaurantId=${tenant}">Download withdrawals CSV</a> and apply it through Toast's Remove subscribers action before outreach.</li>
      <li>Keep Toast's own unsubscribe/bounce suppression in place. Review the final audience and campaign in Toast before sending.</li></ol>
      <p>This is a manual export/import workflow. Nothing is uploaded or sent automatically. Do not treat a CSV import as an automatic welcome-email trigger.</p></html>`,
      { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
  }
  const withdrawn = url.searchParams.get("list") === "withdrawn";
  const rows = await prisma.vaultGuestPreference.findMany({ where: { restaurantId: staff.restaurantId,
    marketingOptIn: !withdrawn, ...(withdrawn ? { withdrawnAt: { not: null } } : {}), guest: { email: { not: null } } },
    orderBy: { updatedAt: "asc" }, select: { consentAt: true, withdrawnAt: true, consentVersion: true,
      guest: { select: { email: true, displayName: true } } } });
  const lines = ["email,name,marketing_opt_in,consent_at,withdrawn_at,consent_version,source",
    ...rows.map(row => [row.guest.email || "", row.guest.displayName || "", withdrawn ? "no" : "yes",
      row.consentAt?.toISOString() || "", row.withdrawnAt?.toISOString() || "", row.consentVersion, "Spirit Vault"].map(cell).join(","))];
  return new Response(lines.join("\r\n"), { headers: { "content-type": "text/csv; charset=utf-8",
    "content-disposition": `attachment; filename="spirit-vault-${withdrawn ? "withdrawn" : "subscribers"}.csv"`, "cache-control": "private, no-store" } });
}
