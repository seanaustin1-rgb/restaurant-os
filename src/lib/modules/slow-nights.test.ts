import { describe, expect, it } from "vitest";
import { forecastSlowNights, median, venueDate, type SalesDay } from "./slow-nights";

// 2026-12-21 is a Monday.
const TODAY = "2026-12-21";

function weeks(perWeekday: Record<number, number>, count = 8): SalesDay[] {
  const out: SalesDay[] = [];
  for (let i = 1; i <= count * 7; i++) {
    const d = new Date(`${TODAY}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - i);
    const sales = perWeekday[d.getUTCDay()];
    if (sales != null) out.push({ date: d.toISOString().slice(0, 10), netSales: sales });
  }
  return out;
}

describe("median", () => {
  it("handles odd and even lengths", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe("forecastSlowNights", () => {
  const steady = { 0: 6000, 1: 3000, 2: 5000, 3: 5000, 4: 6000, 5: 9000, 6: 9000 };

  it("flags a weekday 15%+ and $750+ below the 8-week average day", () => {
    const f = forecastSlowNights(weeks(steady), TODAY);
    // baseline = 43000 / 7
    expect(f.baseline).toBeCloseTo(43000 / 7);
    const monday = f.days[0];
    expect(monday.weekday).toBe(1);
    expect(monday.forecast).toBe(3000);
    expect(monday.flagged).toBe(true);
    expect(monday.status).toBe("soft");
    const friday = f.days.find((d) => d.weekday === 5)!;
    expect(friday.flagged).toBe(false);
  });

  it("does not flag when the gap is under $750 even if over 15%", () => {
    const small = { 0: 1000, 1: 600, 2: 1000, 3: 1000, 4: 1000, 5: 1000, 6: 1000 };
    const f = forecastSlowNights(weeks(small), TODAY);
    expect(f.days[0].gapPct!).toBeGreaterThan(0.15);
    expect(f.days[0].flagged).toBe(false);
  });

  it("excludes closed days (no sales) from forecast and baseline", () => {
    const closedMondays = { ...steady, 1: 0 };
    const f = forecastSlowNights(weeks(closedMondays), TODAY);
    expect(f.days[0].status).toBe("not-enough-history");
    expect(f.baseline).toBeCloseTo(40000 / 6);
  });

  it("needs at least 4 same-weekday samples", () => {
    const f = forecastSlowNights(weeks(steady, 3), TODAY);
    expect(f.days.every((d) => d.status === "not-enough-history" && !d.flagged)).toBe(true);
  });

  it("ignores history older than 8 weeks and today's partial day", () => {
    const old = weeks({ 1: 100 }, 20).filter((d) => d.date < "2026-10-26");
    const f = forecastSlowNights([...weeks(steady), ...old, { date: TODAY, netSales: 1 }], TODAY);
    expect(f.days[0].forecast).toBe(3000);
  });

  it("covers 14 days and returns no flags with no history", () => {
    const f = forecastSlowNights([], TODAY);
    expect(f.days).toHaveLength(14);
    expect(f.baseline).toBeNull();
    expect(f.days.some((d) => d.flagged)).toBe(false);
  });
});

describe("venueDate", () => {
  it("uses the venue calendar day, not UTC", () => {
    // 03:00 UTC on Dec 22 is still Dec 21 in New York.
    expect(venueDate(new Date("2026-12-22T03:00:00Z"), "America/New_York")).toBe("2026-12-21");
    expect(venueDate(new Date("2026-12-22T03:00:00Z"), "UTC")).toBe("2026-12-22");
  });
});
