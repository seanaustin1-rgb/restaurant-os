import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { redirectCodeOutOfUrl } from "@/lib/spirit-vault/credential-url";
import { BAR_QUEUE_PATH, barOnlyDestination } from "@/lib/access/bar-route-policy";
import { teamOnlyDestination } from "@/lib/team/route-policy";

// Public routes don't require authentication.
const isPublicRoute = createRouteMatcher([
  "/",
  "/privacy(.*)",
  "/profit-first(.*)",
  "/sign-in(.*)",
  "/sign-up(.*)",
  // Public Mode-2 instant-estimate demo (no login).
  "/demo(.*)",
  // Public "Live Heartbeat" marketing landing (no login).
  "/heartbeat(.*)",
  // Public guest Spirit Vault surfaces only. The day-code gate is enforced inside
  // these routes (physical-presence), not by Clerk. Kept deliberately NARROW — do
  // NOT broaden to /vault(.*): future authenticated guest-account/member routes
  // (e.g. /vault/account) must stay Clerk-protected by default. The staff placemat
  // (/vault/flights/[id]/placemat) additionally enforces its own staff-role check.
  "/vault",
  "/vault/photo",
  "/vault/flights(.*)",
  // Morning print job on the restaurant PC; the handler requires SPIRIT_VAULT_PRINT_TOKEN.
  "/vault/daily-cards",
  // Anonymous activity needs the server-issued visit cookie; account pages remain protected.
  "/vault/visit/activity",
  // Member sign-in + code redemption (the page is public; the redeem action is auth-gated).
  "/vault/join(.*)",
  // Day-code entry point that unlocks the vault for the day.
  "/v/(.*)",
  // Inngest authenticates via its signing key, not Clerk.
  "/api/inngest(.*)",
  // Stream authenticates this exact machine callback with Webhook-Signature.
  "/api/team/media/webhook",
  // Dev-only helper routes (additionally guarded by NODE_ENV inside each handler).
  "/api/dev(.*)",
]);

// Dev-only helper routes — blocked entirely in production here, as defense in
// depth on top of each handler's own NODE_ENV guard (so a future dev route that
// forgets the guard still can't leak in prod).
const isDevRoute = createRouteMatcher(["/api/dev(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (isDevRoute(req) && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
  const pathname = req.nextUrl.pathname;
  const { userId, sessionClaims } = await auth();
  if (userId) {
    const bar = barOnlyDestination(pathname, sessionClaims?.metadata?.barOnly === true, req.method);
    if (bar === "forbid") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (bar === "redirect") return NextResponse.redirect(new URL(BAR_QUEUE_PATH, req.url));
    const decision = teamOnlyDestination(pathname, sessionClaims?.metadata?.teamOnly === true, req.method);
    if (decision === "forbid") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (decision === "redirect") return NextResponse.redirect(new URL("/team", req.url));
  }
  if ((req.method === "GET" || req.method === "HEAD") && pathname.startsWith("/vault/flights")) {
    return redirectCodeOutOfUrl(new URL(req.url));
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
