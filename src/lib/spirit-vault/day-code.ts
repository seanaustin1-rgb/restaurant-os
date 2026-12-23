import { createHmac, timingSafeEqual } from "crypto";

// Deterministic per-venue, per-day access code for the Spirit Vault "physical
// presence" gate. The code is a pure function of (venue secret, venue-local date,
// tenant), so it is the same all day and any day's placemat can be reprinted
// identically, yet nobody can compute tomorrow's code without the secret. No DB,
// no cron. Without a configured secret, this mechanism cannot grant access.
//
// FUTURE (paid tier): off-premise access becomes a paid entitlement — the gate is
// resolved as `validDayCode OR memberHasOffPremiseEntitlement`, so keep the
// day-code path here free of any "hard wall" assumptions.

// Crockford-style alphabet with the ambiguous glyphs (0/1/O/I) removed, so a code
// read off a printed placemat can't be mistyped into a different valid code.
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_LEN = 6;
const DEFAULT_TZ = "America/New_York";

export function venueTimeZone(): string {
  return process.env.SPIRIT_VAULT_TZ?.trim() || DEFAULT_TZ;
}

function daySecret(): string | null {
  return process.env.SPIRIT_VAULT_DAY_SECRET?.trim() || null;
}

/** Whether a daily code can be issued or validated. */
export function dayGateEnabled(): boolean {
  return daySecret() !== null;
}

function rolloverHour(): number {
  const value = process.env.SPIRIT_VAULT_DAY_ROLLOVER_HOUR?.trim();
  return value && /^(?:[0-9]|1[0-9]|2[0-3])$/.test(value) ? Number(value) : 4;
}

function wallTime(now: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
}

/** Venue service date, including the hours after midnight before rollover. */
export function venueDateKey(now: Date = new Date(), tz: string = venueTimeZone()): string {
  const wall = wallTime(now, tz);
  const calendarDate = new Date(wall).toISOString().slice(0, 10);
  return now >= venueServiceDayStart(calendarDate, tz)
    ? calendarDate
    : new Date(wall - 86400000).toISOString().slice(0, 10);
}

/** Resolve repeated cutoff times to the first occurrence; shift gaps forward. */
export function venueServiceDayStart(date: string, tz: string = venueTimeZone()): Date {
  const local = Date.parse(date + "T00:00:00Z") + rolloverHour() * 3600000;
  // Sample both sides of a possible offset transition, then round-trip each candidate.
  const offsets = new Set([-86400000, 0, 86400000].map(delta => {
    const sample = local + delta;
    return wallTime(new Date(sample), tz) - sample;
  }));
  const candidates = [...offsets].map(offset => {
    const instant = local - offset;
    return { instant, wall: wallTime(new Date(instant), tz) };
  });
  candidates.sort((a, b) => a.wall - b.wall || a.instant - b.instant);
  const match = candidates.find(candidate => candidate.wall >= local);
  return new Date(match?.instant ?? local);
}

/**
 * Deterministic code for a specific venue-local date. `secret`/`tenant` default to
 * env (SPIRIT_VAULT_DAY_SECRET / SPIRIT_VAULT_RESTAURANT_ID) but are injectable for
 * tests and future multi-venue use. Throws if no secret is available.
 */
export function dayCodeFor(dateKey: string, opts: { secret?: string; tenant?: string } = {}): string {
  const secret = opts.secret ?? daySecret();
  if (!secret) throw new Error("SPIRIT_VAULT_DAY_SECRET is not set");
  const tenant = opts.tenant ?? process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim() ?? "";
  const mac = createHmac("sha256", secret).update(`${tenant}:${dateKey}`).digest();
  let out = "";
  for (let i = 0; i < CODE_LEN; i++) out += ALPHABET[mac[i] % ALPHABET.length];
  return out;
}

/** The single tenant whose guest vault the day code unlocks (env), or null. */
export function vaultTenantId(): string | null {
  return process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim() || null;
}

/**
 * May staff of `restaurantId` be shown today's code? Only staff of the vault
 * tenant itself — the code unlocks THAT tenant's guest vault. Staff of any other
 * tenant (including a self-onboarded one) must never see it. Fails closed when
 * SPIRIT_VAULT_RESTAURANT_ID is unset.
 */
export function mayIssueDayCode(restaurantId: string | null | undefined): boolean {
  const tenant = vaultTenantId();
  return Boolean(tenant && restaurantId && restaurantId === tenant);
}

/** Today's code in the venue timezone. Throws if no secret is configured. */
export function todayCode(now: Date = new Date()): string {
  return dayCodeFor(venueDateKey(now));
}

/** Uppercase and drop any glyphs not in the alphabet (spaces, hyphens, typos). */
export function normalizeCode(raw: string): string {
  return (raw || "")
    .toUpperCase()
    .split("")
    .filter((c) => ALPHABET.includes(c))
    .join("");
}

/** Constant-time compare of a provided code against today's code. */
export function isValidDayCode(provided: string | null | undefined, now: Date = new Date()): boolean {
  if (!provided || !dayGateEnabled()) return false;
  const a = Buffer.from(normalizeCode(provided));
  const b = Buffer.from(todayCode(now));
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

/** A recently printed code is expired, not a wrong guess. Never grants access. */
export function isRecentExpiredDayCode(provided: string, now = new Date()): boolean {
  if (!dayGateEnabled()) return false;
  const actual = Buffer.from(normalizeCode(provided));
  if (actual.length !== CODE_LEN) return false;
  const day = new Date(venueDateKey(now) + "T00:00:00Z");
  let matched = false;
  for (let offset = 1; offset <= 14; offset++) {
    day.setUTCDate(day.getUTCDate() - 1);
    const expected = Buffer.from(dayCodeFor(day.toISOString().slice(0, 10)));
    matched = timingSafeEqual(actual, expected) || matched;
  }
  return matched;
}

/** Legacy export name; daily cookies now expire at the venue's service cutoff. */
export function secondsUntilVenueMidnight(now: Date = new Date(), tz: string = venueTimeZone()): number {
  const next = new Date(Date.parse(venueDateKey(now, tz) + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
  return Math.max(1, Math.ceil((venueServiceDayStart(next, tz).getTime() - now.getTime()) / 1000));
}

const CANONICAL_BASE_URL = "https://www.outfrontdata.com";

/**
 * Canonical app origin for absolute links (QR targets). No trailing slash.
 * Guard: a QR is printed ink — if NEXT_PUBLIC_APP_URL resolves to a localhost/loopback
 * value (dev default, or a misconfigured prod env), fall back to the canonical domain
 * so a placemat can never carry a dead localhost link. Runtime redirects self-correct;
 * a printed QR cannot.
 */
export function appBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_APP_URL?.trim() || CANONICAL_BASE_URL).replace(/\/+$/, "");
  try {
    const host = new URL(raw).hostname.toLowerCase().replace(/^\[|\]$/g, ""); // strip IPv6 brackets
    const isLoopback =
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "0.0.0.0" ||
      host === "::1" ||
      /^127\./.test(host);
    if (isLoopback) return CANONICAL_BASE_URL;
  } catch {
    return CANONICAL_BASE_URL; // unparseable → never print a broken QR base
  }
  return raw;
}

/**
 * Absolute URL to encode in a placemat QR. When the gate is enabled it routes
 * through the day-code entry (/v/<code>?to=…); otherwise it links straight to the
 * destination so the QR is still useful before the gate is switched on.
 */
export function qrTargetUrl(toPath: string, opts: { withDayCode: boolean; now?: Date }): string {
  // A gated QR embeds today's code in its /v/<code> URL — anyone who can decode
  // the image has the code. Callers must decide explicitly (withDayCode) and pass
  // true ONLY when mayIssueDayCode() holds for the viewer (INV-6).
  const now = opts.now ?? new Date();
  const base = appBaseUrl();
  const safeTo = toPath.startsWith("/") ? toPath : `/${toPath}`;
  if (!opts.withDayCode || !dayGateEnabled()) return `${base}${safeTo}`;
  return `${base}/v/${todayCode(now)}?to=${encodeURIComponent(safeTo)}`;
}
