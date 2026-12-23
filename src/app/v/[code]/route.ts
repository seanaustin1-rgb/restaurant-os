import { NextResponse, type NextRequest } from "next/server";
import { isRecentExpiredDayCode, isValidDayCode, secondsUntilVenueMidnight, todayCode, venueDateKey } from "@/lib/spirit-vault/day-code";
import { vaultEntryDestination } from "@/lib/spirit-vault/credential-url";
import { vaultClientAddress, vaultIpHash } from "@/lib/spirit-vault/guest-networks";
import { recordWrongVaultCode, vaultCodeLocked } from "@/lib/spirit-vault/throttle.server";
import { REVEAL_COOKIE } from "@/lib/spirit-vault/guest-experience";
import { DAY_COOKIE } from "@/lib/spirit-vault/vault-access";
import { VISIT_COOKIE, visitAccountsEnabled } from "@/lib/spirit-vault/visit";
import { isVaultGuestNetwork, startVisit } from "@/lib/spirit-vault/visit.server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";

// Day-code entry point. A placemat QR resolves here: if the code is today's, we set
// a day-scoped access cookie and forward to the requested vault page; otherwise we
// bounce to the vault landing, which shows the "scan today's placemat" gate.
export const dynamic = "force-dynamic";
const VISIT_DAY_COOKIE = "sv_visit_day";

function entryRedirect(to: URL) {
  return NextResponse.redirect(to, {
    status: 303,
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const url = new URL(req.url);
  const to = vaultEntryDestination(url.searchParams.get("to"), url.origin);

  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  if (!restaurantId) return new Response("Vault unavailable", { status: 503 });
  const rejected = () => entryRedirect(new URL("/vault?gate=expired", url.origin));
  const address = vaultClientAddress(req.headers);
  const now = new Date();
  let ipHash: string;
  let guestNetwork: boolean;
  try {
    ipHash = vaultIpHash(restaurantId, address);
    guestNetwork = await isVaultGuestNetwork(restaurantId, address);
    if (!guestNetwork && await vaultCodeLocked(restaurantId, "day-code", ipHash, now)) return rejected();
    if (!isValidDayCode(params.code, now)) {
      if (!guestNetwork && !isRecentExpiredDayCode(params.code, now))
        await recordWrongVaultCode(restaurantId, "day-code", ipHash, now);
      return rejected();
    }
  } catch {
    return new Response("Vault unavailable", { status: 503 });
  }

  const res = entryRedirect(to);
  const markReveal = () => {
    if (to.pathname.replace(/\/$/, "") === "/vault") res.cookies.set(REVEAL_COOKIE, "1", {
      httpOnly: true, sameSite: "lax", secure: true, path: "/vault", maxAge: 120,
    });
  };
  if (visitAccountsEnabled()) {
    try {
      const { userId } = await auth();
      const guest = userId ? await prisma.guestProfile.findFirst({ where: { clerkUserId: userId, vaultPreferences: { some: { restaurantId } } }, select: { id: true } }) : null;
      const started = await startVisit(restaurantId, req.cookies.get(VISIT_COOKIE)?.value, now, guest?.id, {
        userId: userId ?? undefined, address, ipHash, guestNetwork, deviceDay: req.cookies.get(VISIT_DAY_COOKIE)?.value,
      });
      if (!started) return entryRedirect(new URL("/vault?gate=visit-expired", url.origin));
      // The cookie remains as ownership proof for saving the visit after access
      // expires. Server expiresAt, never cookie age, enforces the four-hour window.
      res.cookies.set(VISIT_COOKIE, started.token, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 30 * 86400 });
      res.cookies.set(VISIT_DAY_COOKIE, venueDateKey(now), {
        httpOnly: true, sameSite: "lax", secure: true, path: "/v", maxAge: secondsUntilVenueMidnight(now),
      });
      markReveal();
      return res;
    } catch { return new Response("Could not start your visit. Please try again.", { status: 503 }); }
  }
  res.cookies.set(DAY_COOKIE, todayCode(now), {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    // Scope to the vault subtree only — this is a same-day bearer credential and has
    // no business being sent to app/admin/API routes.
    path: "/vault",
    maxAge: secondsUntilVenueMidnight(now),
  });
  markReveal();
  return res;
}
