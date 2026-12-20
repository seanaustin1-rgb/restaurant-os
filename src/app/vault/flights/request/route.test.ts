import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ access: vi.fn(), submit: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: null }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined }) }));
vi.mock("@/lib/spirit-vault/vault-access", () => ({ resolveVaultAccess: h.access }));
vi.mock("@/lib/spirit-vault/flight-queue.server", () => ({ submitGuestFlight: h.submit, QueueError: class extends Error {} }));
import { POST } from "./route";
const request = (body = "{}", origin = "https://example.com") => new Request("https://example.com/vault/flights/request", {
  method: "POST", headers: { origin, "content-type": "application/json" }, body,
});
beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo");
  vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "false");
  h.access.mockResolvedValue({ allowed: true }); h.submit.mockResolvedValue({ reference: "ABC12345", total: 20 });
});
it("requires same-origin and a server-verified venue access grant before writes", async () => {
  expect((await POST(request("{}", "https://evil.example"))).status).toBe(403);
  h.access.mockResolvedValue({ allowed: false });
  expect((await POST(request())).status).toBe(403);
  expect(h.submit).not.toHaveBeenCalled();
});
it("uses the configured venue, ignoring any client supplied venue", async () => {
  const response = await POST(request('{"restaurantId":"other"}'));
  expect(response.status).toBe(201);
  expect(h.access).toHaveBeenCalledWith({ restaurantId: "echo", clerkUserId: null });
  expect(h.submit.mock.calls[0][0]).toBe("echo");
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("rejects malformed and oversized requests without writing", async () => {
  expect((await POST(request("bad json"))).status).toBe(400);
  expect((await POST(request(" ".repeat(5001)))).status).toBe(413);
  expect(h.submit).not.toHaveBeenCalled();
});

it("rejects a same-origin request when no guest access mechanism is configured", async () => {
  vi.stubEnv("SPIRIT_VAULT_DAY_SECRET", "");
  const { resolveVaultAccess } = await vi.importActual<typeof import("@/lib/spirit-vault/vault-access")>(
    "@/lib/spirit-vault/vault-access",
  );
  h.access.mockImplementationOnce(resolveVaultAccess);
  expect((await POST(request())).status).toBe(403);
  expect(h.submit).not.toHaveBeenCalled();
});
