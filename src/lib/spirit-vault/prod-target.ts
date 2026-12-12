/**
 * Which Supabase connection a DATABASE_URL is, and whether it belongs to `ref`.
 * Used by scripts/import-spirit-vault.ts before any production write.
 *
 * Supabase identifies the project differently per connection type:
 *   • direct:          host db.<ref>.supabase.co, port 5432 — the host is the identity.
 *   • session pooler:  host *.pooler.supabase.com, port 5432, user postgres.<ref> —
 *                      the pooler routes by that username, so it is the identity.
 *                      Session mode keeps one server connection per client, so an
 *                      interactive transaction is safe.
 *   • transaction pooler: port 6543 (or pgbouncer=true) — statements can land on
 *                      different server connections; NOT safe for the import.
 */
export type SupabaseTarget =
  | "direct"
  | "session-pooler"
  | "transaction-pooler"
  | "other-project"
  | "unrecognized";

export function classifySupabaseTarget(dbUrl: string | undefined, ref: string): SupabaseTarget {
  if (!dbUrl || !ref) return "unrecognized";
  let u: URL;
  try {
    u = new URL(dbUrl);
  } catch {
    return "unrecognized";
  }
  const want = ref.trim().toLowerCase();
  const host = u.hostname.toLowerCase();
  const port = u.port || "5432";
  const user = decodeURIComponent(u.username).toLowerCase();

  if (host.endsWith(".pooler.supabase.com")) {
    if (port === "6543" || /pgbouncer=true/i.test(u.search)) return "transaction-pooler";
    if (port !== "5432") return "unrecognized";
    return user === `postgres.${want}` ? "session-pooler" : "other-project";
  }
  const direct = host.match(/^db\.([a-z0-9]+)\.supabase\.co$/);
  if (direct) {
    if (port !== "5432") return "unrecognized";
    return direct[1] === want ? "direct" : "other-project";
  }
  return "unrecognized";
}
