import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { dayGateEnabled, isValidDayCode } from "./day-code";
import { hasActiveMembership } from "./membership";
import { visitAccountsEnabled } from "./visit";
import { currentVisit } from "./visit.server";

// Protected Vault access requires an on-site grant or an active membership at this venue.

export const DAY_COOKIE = "sv_day";

export type VaultAccess = { allowed: boolean; via: "day-code" | "visit" | "member-offpremise" | null };

export async function resolveVaultAccess(opts: {
  restaurantId: string;
  providedCode?: string | null;
  clerkUserId?: string | null;
}): Promise<VaultAccess> {
  // On-site: today's code, provided directly or via the day cookie.
  if (visitAccountsEnabled()) {
    try { if (await currentVisit(opts.restaurantId, true, opts.clerkUserId)) return { allowed: true, via: "visit" }; }
    catch { /* Missing migration or lookup errors must never grant access. */ }
  } else if (dayGateEnabled()) {
    if (isValidDayCode(opts.providedCode)) return { allowed: true, via: "day-code" };
    const cookieCode = cookies().get(DAY_COOKIE)?.value;
    if (isValidDayCode(cookieCode)) return { allowed: true, via: "day-code" };
  }

  // Member tier: an active membership unlocks the vault anywhere, no day code needed.
  if (opts.clerkUserId) {
    try {
      if (await hasActiveMembership(prisma, opts.clerkUserId, opts.restaurantId)) {
        return { allowed: true, via: "member-offpremise" };
      }
    } catch {
      // Fail-closed: a lookup error must not grant access.
    }
  }

  return { allowed: false, via: null };
}
