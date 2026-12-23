import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  appBaseUrl,
  dayCodeFor,
  dayGateEnabled,
  isValidDayCode,
  isRecentExpiredDayCode,
  mayIssueDayCode,
  normalizeCode,
  qrTargetUrl,
  secondsUntilVenueMidnight,
  todayCode,
  vaultTenantId,
  venueDateKey,
  venueServiceDayStart,
} from "./day-code";

const ORIG = { ...process.env };

beforeEach(() => {
  process.env.SPIRIT_VAULT_DAY_SECRET = "test-secret-abc";
  process.env.SPIRIT_VAULT_RESTAURANT_ID = "rest-1";
  process.env.SPIRIT_VAULT_TZ = "America/New_York";
  delete process.env.SPIRIT_VAULT_DAY_ROLLOVER_HOUR;
  delete process.env.NEXT_PUBLIC_APP_URL;
});
afterEach(() => {
  process.env = { ...ORIG };
});

describe("dayCodeFor", () => {
  it("is deterministic for the same date + secret + tenant", () => {
    expect(dayCodeFor("2026-08-18")).toBe(dayCodeFor("2026-08-18"));
  });

  it("changes from one day to the next", () => {
    expect(dayCodeFor("2026-08-18")).not.toBe(dayCodeFor("2026-08-19"));
  });

  it("differs by tenant", () => {
    expect(dayCodeFor("2026-08-18", { tenant: "a" })).not.toBe(dayCodeFor("2026-08-18", { tenant: "b" }));
  });

  it("differs by secret (can't be computed without it)", () => {
    expect(dayCodeFor("2026-08-18", { secret: "s1" })).not.toBe(dayCodeFor("2026-08-18", { secret: "s2" }));
  });

  it("uses only unambiguous alphabet glyphs and is 6 chars", () => {
    const code = dayCodeFor("2026-08-18");
    expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  });

  it("throws when no secret is configured", () => {
    delete process.env.SPIRIT_VAULT_DAY_SECRET;
    expect(() => dayCodeFor("2026-08-18")).toThrow(/SECRET/i);
  });
});

describe("gate enablement", () => {
  it("is enabled only when a secret is set", () => {
    expect(dayGateEnabled()).toBe(true);
    delete process.env.SPIRIT_VAULT_DAY_SECRET;
    expect(dayGateEnabled()).toBe(false);
  });
});

describe("normalizeCode", () => {
  it("uppercases and strips spaces/hyphens/ambiguous glyphs", () => {
    expect(normalizeCode(" k7q2-m9 ")).toBe("K7Q2M9");
  });
});

describe("isValidDayCode", () => {
  it("accepts today's code, case-insensitively", () => {
    const now = new Date("2026-08-18T15:00:00Z");
    const code = todayCode(now);
    expect(isValidDayCode(code.toLowerCase(), now)).toBe(true);
  });

  it("rejects an empty/garbage code", () => {
    const now = new Date("2026-08-18T15:00:00Z");
    expect(isValidDayCode("", now)).toBe(false);
    expect(isValidDayCode("ZZZZZZ", now)).toBe(false);
  });

  it("rejects yesterday's code (forces on-site today)", () => {
    const today = new Date("2026-08-18T15:00:00Z");
    const yesterday = new Date("2026-08-17T15:00:00Z");
    const stale = todayCode(yesterday);
    // Extremely unlikely collision; guard the assertion's premise.
    if (stale !== todayCode(today)) {
      expect(isValidDayCode(stale, today)).toBe(false);
    }
  });

  it("is false when the gate is disabled (no secret)", () => {
    const now = new Date("2026-08-18T15:00:00Z");
    const code = todayCode(now);
    delete process.env.SPIRIT_VAULT_DAY_SECRET;
    expect(isValidDayCode(code, now)).toBe(false);
  });
});

describe("venueDateKey", () => {
  it("rolls the date in the venue timezone, not UTC", () => {
    // 02:30 UTC on the 18th is still 22:30 on the 17th in New York.
    const instant = new Date("2026-08-18T02:30:00Z");
    expect(venueDateKey(instant, "America/New_York")).toBe("2026-08-17");
    expect(venueDateKey(instant, "UTC")).toBe("2026-08-17");
  });
});

describe("secondsUntilVenueMidnight", () => {
  it("is within (0, 86400] and shrinks as the day advances", () => {
    const morning = new Date("2026-08-18T12:00:00Z"); // 08:00 ET
    const evening = new Date("2026-08-18T23:00:00Z"); // 19:00 ET
    const m = secondsUntilVenueMidnight(morning);
    const e = secondsUntilVenueMidnight(evening);
    expect(m).toBeGreaterThan(0);
    expect(m).toBeLessThanOrEqual(86400);
    expect(e).toBeLessThan(m);
  });
});

describe("qrTargetUrl", () => {
  it("routes through the day-code entry when the gate is enabled", () => {
    const now = new Date("2026-08-18T15:00:00Z");
    const url = qrTargetUrl("/vault/flights/abc", { withDayCode: true, now });
    expect(url).toBe(`https://www.outfrontdata.com/v/${todayCode(now)}?to=${encodeURIComponent("/vault/flights/abc")}`);
  });

  it("never embeds the code when the caller may not be shown it (INV-6)", () => {
    const url = qrTargetUrl("/vault/flights/abc", { withDayCode: false });
    expect(url).toBe("https://www.outfrontdata.com/vault/flights/abc");
    expect(url).not.toContain(todayCode());
  });

  it("links straight to the destination when the gate is disabled", () => {
    delete process.env.SPIRIT_VAULT_DAY_SECRET;
    expect(qrTargetUrl("/vault/flights/abc", { withDayCode: true })).toBe("https://www.outfrontdata.com/vault/flights/abc");
  });

  it("honors NEXT_PUBLIC_APP_URL and trims a trailing slash", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://staging.example.com/";
    expect(appBaseUrl()).toBe("https://staging.example.com");
    delete process.env.SPIRIT_VAULT_DAY_SECRET;
    expect(qrTargetUrl("/vault", { withDayCode: true })).toBe("https://staging.example.com/vault");
  });

  it("never emits a loopback base for a QR (falls back to canonical)", () => {
    for (const v of [
      "http://localhost:3000",
      "http://127.0.0.1:3000/",
      "http://0.0.0.0",
      "http://[::1]:3000",
      "http://app.localhost:3000",
      "not-a-url",
    ]) {
      process.env.NEXT_PUBLIC_APP_URL = v;
      expect(appBaseUrl()).toBe("https://www.outfrontdata.com");
    }
  });
});

describe("mayIssueDayCode (who may be SHOWN today's code)", () => {
  it("allows only staff of the vault tenant", () => {
    expect(mayIssueDayCode("rest-1")).toBe(true);
  });

  it("refuses any other tenant — e.g. a self-onboarded restaurant", () => {
    expect(mayIssueDayCode("rest-attacker")).toBe(false);
  });

  it("fails closed when the vault tenant is unset or the caller has none", () => {
    expect(mayIssueDayCode(null)).toBe(false);
    expect(mayIssueDayCode("")).toBe(false);
    delete process.env.SPIRIT_VAULT_RESTAURANT_ID;
    expect(vaultTenantId()).toBeNull();
    expect(mayIssueDayCode("rest-1")).toBe(false);
  });
});

it.each([
  ["2026-12-23T04:59:00Z", "2026-12-22"],
  ["2026-12-23T05:05:00Z", "2026-12-22"],
  ["2026-12-23T08:59:00Z", "2026-12-22"],
  ["2026-12-23T09:00:00Z", "2026-12-23"],
])("uses the 4 am service-day boundary at %s", (instant, date) => {
  expect(venueDateKey(new Date(instant), "America/New_York")).toBe(date);
});

it("starts a repeated cutoff at its first occurrence without rolling back the service date", () => {
  process.env.SPIRIT_VAULT_DAY_ROLLOVER_HOUR = "2";
  const tz = "Europe/Berlin";
  expect(venueServiceDayStart("2026-10-25", tz).toISOString()).toBe("2026-10-25T00:00:00.000Z");
  expect(venueDateKey(new Date("2026-10-24T23:59:59Z"), tz)).toBe("2026-10-24");
  expect(venueDateKey(new Date("2026-10-25T00:30:00Z"), tz)).toBe("2026-10-25");
  expect(venueDateKey(new Date("2026-10-25T01:30:00Z"), tz)).toBe("2026-10-25");
  expect(secondsUntilVenueMidnight(new Date("2026-10-24T23:59:59Z"), tz)).toBe(1);
});

it("shifts a missing cutoff forward and uses the same instant for the service date", () => {
  process.env.SPIRIT_VAULT_DAY_ROLLOVER_HOUR = "2";
  const tz = "America/New_York";
  expect(venueServiceDayStart("2026-03-08", tz).toISOString()).toBe("2026-03-08T07:00:00.000Z");
  expect(venueDateKey(new Date("2026-03-08T06:59:59Z"), tz)).toBe("2026-03-07");
  expect(venueDateKey(new Date("2026-03-08T07:00:00Z"), tz)).toBe("2026-03-08");
});

it("recognizes prior venue days without granting them access", () => {
  const now = new Date("2026-12-23T08:00:00Z"); // December 22 service day, before 4 a.m.
  for (const date of ["2026-12-21", "2026-12-08"]) {
    expect(isRecentExpiredDayCode(dayCodeFor(date), now)).toBe(true);
    expect(isValidDayCode(dayCodeFor(date), now)).toBe(false);
  }
  expect(isRecentExpiredDayCode(dayCodeFor("2026-12-07"), now)).toBe(false);
  expect(isValidDayCode(dayCodeFor("2026-12-22"), now)).toBe(true);
});
