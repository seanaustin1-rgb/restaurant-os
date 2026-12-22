const reservedPath = "/vault/flights/request";
const vaultPage = /^\/vault(?:\/flights(?:\/[A-Za-z0-9_-]+)?)?\/?$/;

export function vaultEntryDestination(to: string | null, origin: string): URL {
  const fallback = new URL("/vault", origin);
  if (!to?.startsWith("/vault")) return fallback;
  const target = new URL(to, origin);
  if (target.origin !== fallback.origin || !vaultPage.test(target.pathname) || target.pathname.replace(/\/$/, "") === reservedPath) return fallback;
  target.searchParams.delete("k");
  target.hash = "";
  return target;
}

export function redirectCodeOutOfUrl(url: URL): Response | undefined {
  if (!vaultPage.test(url.pathname) || url.pathname.replace(/\/$/, "") === reservedPath || !url.searchParams.has("k")) return;
  const code = url.searchParams.get("k")?.toUpperCase().replace(/[^0-9A-Z]/g, "");
  const destination = vaultEntryDestination(url.pathname + url.search, url.origin);
  const next = code ? new URL(`/v/${code}`, url.origin) : destination;
  if (code && (destination.pathname !== "/vault" || destination.search))
    next.searchParams.set("to", destination.pathname + destination.search);
  return new Response(null, {
    status: 303,
    headers: { Location: next.href, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
