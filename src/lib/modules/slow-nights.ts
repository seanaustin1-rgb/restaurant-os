import { prisma } from "@/lib/prisma";

// Slow-night forecast (marketing phase 1, docs/marketing/PHASE-1-BUILD-SPEC.md §4).
// Read-only and deterministic: flags upcoming days that history says run soft.
//   forecast(day) = median earned net sales of the last 8 same-weekdays (open days only)
//   baseline      = mean earned net sales over the same 8 weeks (open days only)
//   flag          = forecast is ≥15% AND ≥$750 below baseline
// Earned basis = DailySales.netSales with source "toast", the same basis allocation uses.
// Fewer than MIN_POINTS same-weekday samples: "not enough history", never a flag.

export const WEEKS = 8;
export const MIN_POINTS = 4;
export const FLAG_PCT = 0.15;
export const FLAG_DOLLARS = 750;
export const HORIZON_DAYS = 14;

export interface SalesDay {
  date: string; // YYYY-MM-DD
  netSales: number;
}

export interface ForecastDay {
  date: string;
  weekday: number; // 0 = Sunday, UTC calendar
  forecast: number | null;
  samples: number;
  gapDollars: number | null; // baseline - forecast
  gapPct: number | null;
  flagged: boolean;
  status: "ok" | "soft" | "not-enough-history";
}

export interface SlowNightForecast {
  baseline: number | null;
  historyFrom: string | null;
  historyTo: string | null;
  days: ForecastDay[];
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekdayName = (d: number) => WEEKDAYS[d];

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}
function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDate(d);
}
function weekdayOf(iso: string) {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}
export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Pure forecast. `history` is any daily sales; only open days (netSales > 0) inside the
 * 8 weeks ending the day before `today` count. Forecasts `today` .. today+13.
 */
export function forecastSlowNights(history: SalesDay[], today: string): SlowNightForecast {
  const historyTo = addDays(today, -1);
  const historyFrom = addDays(today, -WEEKS * 7);
  const open = history.filter((d) => d.netSales > 0 && d.date >= historyFrom && d.date <= historyTo);

  const baseline = open.length ? open.reduce((s, d) => s + d.netSales, 0) / open.length : null;
  const byWeekday = new Map<number, number[]>();
  for (const d of open) {
    const w = weekdayOf(d.date);
    byWeekday.set(w, [...(byWeekday.get(w) ?? []), d.netSales]);
  }

  const days: ForecastDay[] = [];
  for (let i = 0; i < HORIZON_DAYS; i++) {
    const date = addDays(today, i);
    const weekday = weekdayOf(date);
    const samples = byWeekday.get(weekday) ?? [];
    if (samples.length < MIN_POINTS || baseline == null) {
      days.push({ date, weekday, forecast: null, samples: samples.length, gapDollars: null, gapPct: null, flagged: false, status: "not-enough-history" });
      continue;
    }
    const forecast = median(samples);
    const gapDollars = baseline - forecast;
    const gapPct = baseline > 0 ? gapDollars / baseline : 0;
    const flagged = gapPct >= FLAG_PCT && gapDollars >= FLAG_DOLLARS;
    days.push({ date, weekday, forecast, samples: samples.length, gapDollars, gapPct, flagged, status: flagged ? "soft" : "ok" });
  }

  return { baseline, historyFrom: open.length ? historyFrom : null, historyTo: open.length ? historyTo : null, days };
}

/** Calendar date (YYYY-MM-DD) of `now` in the venue's timezone. */
export function venueDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export async function loadSlowNights(restaurantId: string, now = new Date()): Promise<SlowNightForecast> {
  const r = await prisma.restaurant.findUnique({ where: { id: restaurantId }, select: { timezone: true } });
  const today = venueDate(now, r?.timezone ?? "America/New_York");
  const from = new Date(`${addDays(today, -WEEKS * 7)}T00:00:00Z`);
  const rows = await prisma.dailySales.findMany({
    where: { restaurantId, source: "toast", date: { gte: from, lt: new Date(`${today}T00:00:00Z`) } },
    select: { date: true, netSales: true },
    orderBy: { date: "asc" },
  });
  return forecastSlowNights(
    rows.map((r) => ({ date: isoDate(r.date), netSales: Number(r.netSales) })),
    today,
  );
}
