import { NextResponse, type NextRequest } from "next/server";
import { isValidDayCode, secondsUntilVenueMidnight, todayCode } from "@/lib/spirit-vault/day-code";
import { DAY_COOKIE } from "@/lib/spirit-vault/vault-access";
import { VISIT_COOKIE, visitAccountsEnabled } from "@/lib/spirit-vault/visit";
import { startVisit } from "@/lib/spirit-vault/visit.server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";

// Day-code entry point. A placemat QR resolves here: if the code is today's, we set
// a day-scoped access cookie and forward to the requested vault page; otherwise we
// bounce to the vault landing, which shows the "scan today's placemat" gate.
export const dynamic = "force-dynamic";

// Internal-only redirect target — never an absolute/off-site URL (open-redirect guard).
function safeTo(to: string | null): string {
  if (!to || !to.startsWith("/vault")) return "/vault";
  return to;
}

export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const url = new URL(req.url);
  const to = safeTo(url.searchParams.get("to"));

  if (!isValidDayCode(params.code)) {
    const dest = new URL("/vault", url.origin);
    dest.searchParams.set("gate", "expired");
    return NextResponse.redirect(dest);
  }

  const res = NextResponse.redirect(new URL(to, url.origin));
  if (visitAccountsEnabled()) {
    const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
    if (!restaurantId) return new Response("Vault unavailable", { status: 503 });
    try {
      const { userId } = await auth();
      const guest = userId ? await prisma.guestProfile.findFirst({ where: { clerkUserId: userId, vaultPreferences: { some: { restaurantId } } }, select: { id: true } }) : null;
      const started = await startVisit(restaurantId, req.cookies.get(VISIT_COOKIE)?.value, new Date(), guest?.id);
      if (!started) return NextResponse.redirect(new URL("/vault?gate=visit-expired", url.origin));
      // The cookie remains as ownership proof for saving the visit after access
      // expires. Server expiresAt, never cookie age, enforces the four-hour window.
      res.cookies.set(VISIT_COOKIE, started.token, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 30 * 86400 });
      return res;
    } catch { return new Response("Could not start your visit. Please try again.", { status: 503 }); }
  }
  res.cookies.set(DAY_COOKIE, todayCode(), {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    // Scope to the vault subtree only — this is a same-day bearer credential and has
    // no business being sent to app/admin/API routes.
    path: "/vault",
    maxAge: secondsUntilVenueMidnight(),
  });
  return res;
}
