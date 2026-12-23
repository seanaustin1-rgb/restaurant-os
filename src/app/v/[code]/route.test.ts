import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const h = vi.hoisted(() => ({ guestNetwork: vi.fn(), recent: vi.fn(), locked: vi.fn(), wrong: vi.fn(), valid: vi.fn(), start: vi.fn(), auth: vi.fn(), profile: vi.fn() }));
vi.mock("@/lib/spirit-vault/throttle.server", () => ({ vaultCodeLocked: h.locked, recordWrongVaultCode: h.wrong }));
vi.mock("@/lib/spirit-vault/day-code", () => ({ isValidDayCode: h.valid, isRecentExpiredDayCode: h.recent, todayCode: () => "TODAY", venueDateKey: () => "2026-12-14", secondsUntilVenueMidnight: () => 1000 }));
vi.mock("@/lib/spirit-vault/vault-access", () => ({ DAY_COOKIE: "sv_day" }));
vi.mock("@/lib/spirit-vault/visit.server", () => ({ startVisit: h.start, isVaultGuestNetwork: h.guestNetwork }));
vi.mock("@clerk/nextjs/server", () => ({ auth: h.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { guestProfile: { findFirst: h.profile } } }));
import { GET } from "./route";
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("SPIRIT_VAULT_RATE_SECRET", "test-secret"); vi.stubEnv("VERCEL", ""); h.locked.mockResolvedValue(false); h.guestNetwork.mockResolvedValue(false); vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "true"); vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo"); h.valid.mockReturnValue(true); h.auth.mockResolvedValue({ userId: null }); h.start.mockResolvedValue({ token: "a".repeat(64), visit: { id: "visit", dayKey: "2026-12-14" } }); });
afterEach(() => vi.unstubAllEnvs());
const req = () => new NextRequest("https://echo.test/v/TODAY?to=/vault/flights", { headers: { cookie: `sv_visit=${"b".repeat(64)}` } });
it("passes existing browser proof to the server timer and issues a protected credential", async () => {
  const response = await GET(req(), { params: { code: "TODAY" } });
  expect(h.start).toHaveBeenCalledWith("echo", "b".repeat(64), expect.any(Date), undefined, expect.objectContaining({ ipHash: expect.any(String) }));
  expect(response.headers.get("location")).toBe("https://echo.test/vault/flights");
  const cookie = response.headers.get("set-cookie")!;
  expect(cookie).toContain("HttpOnly"); expect(cookie).toContain("Secure"); expect(cookie).toContain("SameSite=lax"); expect(cookie).toContain("Path=/"); expect(cookie).not.toContain("sv_day="); expect(cookie).toContain("sv_visit_day=2026-12-14");
});
it("does not grant access when the visit expired or storage failed", async () => {
  h.start.mockResolvedValueOnce(null); const expired = await GET(req(), { params: { code: "TODAY" } });
  expect(expired.headers.get("location")).toContain("gate=visit-expired"); expect(expired.headers.get("set-cookie")).toBeNull();
  h.start.mockRejectedValueOnce(new Error("offline")); expect((await GET(req(), { params: { code: "TODAY" } })).status).toBe(503);
});
it("rejects obsolete QR codes before starting visits and preserves the flag-off legacy route", async () => {
  h.valid.mockReturnValueOnce(false); await GET(req(), { params: { code: "OLD" } }); expect(h.start).not.toHaveBeenCalled();
  vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "false"); const legacy = await GET(req(), { params: { code: "TODAY" } });
  expect(legacy.headers.get("set-cookie")).toContain("sv_day=TODAY"); expect(h.start).not.toHaveBeenCalled();
});
it("a table QR lands on the clean guest home with no second code entry", async () => {
  const response = await GET(new NextRequest("https://echo.test/v/TODAY"), { params: { code: "TODAY" } });
  // Straight to /vault: access rides in the cookie, never in the URL a guest might share.
  expect(response.headers.get("location")).toBe("https://echo.test/vault");
  expect(response.headers.get("location")).not.toContain("TODAY");
});

it("redirects to a clean guest page with no referrer or caching", async () => {
  const url = new URL("https://echo.test/v/TODAY");
  url.searchParams.set("to", "/vault/flights/flight-1?k=OLD&count=3");
  const response = await GET(new NextRequest(url), { params: { code: "TODAY" } });
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe("https://echo.test/vault/flights/flight-1?count=3");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect(response.headers.get("cache-control")).toContain("no-store");
});

it("counts a wrong code, not a correct scan, and disguises a lockout as an invalid code", async () => {
  h.valid.mockReturnValueOnce(false);
  const rejected = await GET(req(), { params: { code: "WRONG" } });
  expect(h.wrong).toHaveBeenCalledOnce();
  await GET(req(), { params: { code: "TODAY" } });
  expect(h.wrong).toHaveBeenCalledOnce();
  h.locked.mockResolvedValueOnce(true);
  const locked = await GET(req(), { params: { code: "TODAY" } });
  expect(locked.headers.get("location")).toBe(rejected.headers.get("location"));
  expect(locked.headers.get("set-cookie")).toBeNull();
  expect(h.wrong).toHaveBeenCalledOnce();
  expect(h.start).toHaveBeenCalledOnce();
});

it.each([false, true])("five stale scans do not prevent a valid scan (guest network: %s)", async guestNetwork => {
  h.guestNetwork.mockResolvedValue(guestNetwork);
  h.valid.mockImplementation(code => code === "TODAY");
  h.recent.mockImplementation(code => /^STALE[1-5]$/.test(code));
  let wrong = 0;
  h.wrong.mockImplementation(async () => { wrong++; });
  h.locked.mockImplementation(async () => wrong >= 5);
  for (let day = 1; day <= 5; day++) {
    const stale = await GET(req(), { params: { code: "STALE" + day } });
    expect(stale.headers.get("location")).toContain("gate=expired");
    expect(stale.headers.get("set-cookie")).toBeNull();
  }
  const today = await GET(req(), { params: { code: "TODAY" } });
  expect(today.headers.get("set-cookie")).toContain("sv_visit=");
  expect(h.wrong).not.toHaveBeenCalled();
});

it("bypasses both checking and recording lockouts on guest Wi-Fi", async () => {
  h.guestNetwork.mockResolvedValue(true);
  h.locked.mockResolvedValue(true);
  h.valid.mockReturnValueOnce(false);
  expect((await GET(req(), { params: { code: "WRONG" } })).headers.get("location")).toContain("gate=expired");
  expect((await GET(req(), { params: { code: "TODAY" } })).headers.get("set-cookie")).toContain("sv_visit=");
  expect(h.locked).not.toHaveBeenCalled();
  expect(h.wrong).not.toHaveBeenCalled();
});

it("offers the reveal only on successful guest-home entry, including day-code mode", async () => {
  vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "false");
  const home = () => new NextRequest("https://echo.test/v/TODAY");
  expect((await GET(home(), { params: { code: "TODAY" } })).headers.get("set-cookie")).toContain("sv_reveal_entry=1");
  const flight = new NextRequest("https://echo.test/v/TODAY?to=/vault/flights");
  expect((await GET(flight, { params: { code: "TODAY" } })).headers.get("set-cookie")).not.toContain("sv_reveal_entry");
  h.valid.mockReturnValueOnce(false);
  expect((await GET(home(), { params: { code: "WRONG" } })).headers.get("set-cookie")).toBeNull();
});
