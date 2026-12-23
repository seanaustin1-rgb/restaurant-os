import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ venue: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { restaurant: { findUnique: h.venue } } }));
import { GET } from "@/app/vault/daily-cards/route";
import { dailyCardSheet, dailyCardTokenValid } from "./daily-cards";
import { todayCode } from "./day-code";

const token = "t".repeat(40);
const call = (authorization?: string) => GET(new Request("https://x.test/vault/daily-cards", authorization ? { headers: { authorization } } : undefined));
beforeEach(() => {
  vi.stubEnv("SPIRIT_VAULT_PRINT_TOKEN", token); vi.stubEnv("SPIRIT_VAULT_DAY_SECRET", "day"); vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo");
  h.venue.mockReset().mockResolvedValue({ name: "Stone <Grille>" });
});
afterEach(() => vi.unstubAllEnvs());

it("refuses a missing, wrong or malformed token, and stays off when unset or weak", async () => {
  for (const bad of [undefined, "Bearer wrong", token, "Bearer "]) expect((await call(bad)).status).toBe(404);
  for (const weak of ["", "short"]) {
    vi.stubEnv("SPIRIT_VAULT_PRINT_TOKEN", weak);
    expect(dailyCardTokenValid("Bearer " + weak)).toBe(false);
  }
  expect(h.venue).not.toHaveBeenCalled();
});
it("returns two copies of today's card, escaped and uncached", async () => {
  const res = await call("Bearer " + token), html = await res.text();
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(html.split(`<div class="code">${todayCode()}</div>`)).toHaveLength(3);
  expect(html).toContain("Stone &lt;Grille&gt;"); expect(html).not.toContain("<Grille>");
});
it("labels the 4 a.m. service day, not the calendar day", async () => {
  expect(await dailyCardSheet("echo", "V", new Date("2026-12-23T07:00:00Z"))).toContain("Tuesday, December 22");
  expect(await dailyCardSheet("echo", "V", new Date("2026-12-23T15:00:00Z"))).toContain("Wednesday, December 23");
});
it("never prints another tenant's code or a sheet without a code", async () => {
  expect(await dailyCardSheet("other", "V")).toBeNull();
  vi.stubEnv("SPIRIT_VAULT_DAY_SECRET", "");
  expect((await call("Bearer " + token)).status).toBe(503);
});
