import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ allow: vi.fn(), auth: vi.fn(), visit: vi.fn(), record: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: h.auth }));
vi.mock("@/lib/spirit-vault/visit.server", () => ({ currentVisit: h.visit, recordVisitActivity: h.record }));
vi.mock("@/lib/spirit-vault/throttle.server", () => ({ allowVaultActivity: h.allow }));
import { GET, POST } from "./route";
const request = (body = '{"kind":"view","slug":"rye","guestId":"forged"}', origin = "https://echo.test") => new Request("https://echo.test/vault/visit/activity", { method: "POST", headers: { origin }, body });
beforeEach(() => { vi.resetAllMocks(); h.allow.mockResolvedValue(true); vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "true"); vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo"); h.auth.mockResolvedValue({ userId: null }); h.visit.mockResolvedValue({ id: "cookie-visit" }); });
afterEach(() => vi.unstubAllEnvs());
it("derives visit ownership from the cookie and rejects cross-origin activity", async () => {
  expect((await POST(request(undefined, "https://other.test"))).status).toBe(403); expect(h.record).not.toHaveBeenCalled();
  expect((await POST(request())).status).toBe(204);
  expect(h.visit).toHaveBeenCalledWith("echo", true, null);
  expect(h.record).toHaveBeenCalledWith("echo", "cookie-visit", expect.any(Object));
});
it("rejects expired visits, malformed input and oversized requests", async () => {
  h.visit.mockResolvedValue(null); expect((await POST(request())).status).toBe(403); expect(h.record).not.toHaveBeenCalled();
  h.visit.mockResolvedValue({ id: "cookie-visit" }); expect((await POST(request("{"))).status).toBe(400);
  expect((await POST(request("x".repeat(5001)))).status).toBe(413); expect(h.record).not.toHaveBeenCalled();
});
it("does not touch the new schema before enablement", async () => {
  vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "false"); expect((await POST(request())).status).toBe(404);
  expect(h.visit).not.toHaveBeenCalled(); expect(h.record).not.toHaveBeenCalled();
});

it("returns only the current cookie-owned visit expiry, without writing activity", async () => {
  h.visit.mockResolvedValueOnce({ id: "private", expiresAt: new Date("2026-12-22T18:00:00Z") });
  const response = await GET();
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({ expiresAt: "2026-12-22T18:00:00.000Z" });
  expect(h.visit).toHaveBeenCalledWith("echo", true, null);
  h.visit.mockResolvedValueOnce(null);
  expect((await GET()).status).toBe(403);
  expect(h.record).not.toHaveBeenCalled();
});

it("does not record activity after the venue visit limit", async () => {
  h.allow.mockResolvedValueOnce(false);
  expect((await POST(request())).status).toBe(429);
  expect(h.allow).toHaveBeenCalledWith("echo", "cookie-visit");
  expect(h.record).not.toHaveBeenCalled();
});
