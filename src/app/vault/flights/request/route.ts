import { auth } from "@clerk/nextjs/server";
import { resolveVaultAccess } from "@/lib/spirit-vault/vault-access";
import { QueueError, submitGuestFlight } from "@/lib/spirit-vault/flight-queue.server";
import { currentVisit } from "@/lib/spirit-vault/visit.server";
import { visitAccountsEnabled } from "@/lib/spirit-vault/visit";

export const dynamic = "force-dynamic";
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "cache-control": "private, no-store" } });

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Invalid request origin." }, 403);
  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  if (!restaurantId) return json({ error: "Flight sending is unavailable." }, 503);
  const { userId } = await auth();
  if (!(await resolveVaultAccess({ restaurantId, clerkUserId: userId })).allowed)
    return json({ error: "Unlock today's Vault before sending a flight." }, 403);
  try {
    if (Number(request.headers.get("content-length")) > 5000) return json({ error: "Request too large." }, 413);
    const body = await request.text();
    if (body.length > 5000) return json({ error: "Request too large." }, 413);
    let input: unknown;
    try { input = JSON.parse(body); } catch { return json({ error: "Invalid request." }, 400); }
    const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    const visit = visitAccountsEnabled() ? await currentVisit(restaurantId, true, userId) : null;
    if (visitAccountsEnabled() && !visit) return json({ error: "Sending a flight requires an active restaurant visit." }, 403);
    return json(await submitGuestFlight(restaurantId, input, address, visit ? { visitId: visit.id } : {}), 201);
  } catch (error) {
    if (error instanceof QueueError) return json({ error: error.message }, error.status);
    console.error("Guest flight queue unavailable", error);
    return json({ error: "The flight was not sent. Please try again shortly." }, 503);
  }
}
