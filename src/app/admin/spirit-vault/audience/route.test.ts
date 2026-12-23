import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ staff: vi.fn(), rows: vi.fn() }));
vi.mock("@/lib/spirit-vault/printed-menu.server", () => ({ menuStaff: h.staff }));
vi.mock("@/lib/prisma", () => ({ prisma: { vaultGuestEmailConsent: { findMany: h.rows } } }));
import { GET } from "./route";
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "true"); h.staff.mockResolvedValue({ restaurantId: "echo" }); h.rows.mockResolvedValue([{ email: "consented@example.com", preference: { guest: { displayName: '=HYPERLINK("bad")' } }, consentAt: new Date("2026-12-14Z"), withdrawnAt: null, consentVersion: "echo-email-v1" }]); });
afterEach(() => vi.unstubAllEnvs());
it("requires staff and scopes subscriber export to verified venue preferences", async () => {
  h.staff.mockResolvedValueOnce(null); expect((await GET(new Request("https://echo.test/admin/spirit-vault/audience?list=subscribers"))).status).toBe(403); expect(h.rows).not.toHaveBeenCalled();
  const response = await GET(new Request("https://echo.test/admin/spirit-vault/audience?list=subscribers"));
  expect(h.rows.mock.calls[0][0].where).toEqual({ restaurantId: "echo", withdrawnAt: null });
  expect(response.headers.get("cache-control")).toContain("no-store"); expect(await response.text()).toContain("\"'=HYPERLINK(\"\"bad\"\")\"");
});
it("exports withdrawals separately and does not read contacts on the guide page", async () => {
  await GET(new Request("https://echo.test/admin/spirit-vault/audience")); expect(h.rows).not.toHaveBeenCalled();
  await GET(new Request("https://echo.test/admin/spirit-vault/audience?list=withdrawn"));
  expect(h.rows.mock.calls[0][0].where).toMatchObject({ restaurantId: "echo", withdrawnAt: { not: null } });
});
it("avoids the unmigrated schema while disabled", async () => {
  vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "false"); expect((await GET(new Request("https://echo.test/admin/spirit-vault/audience?list=subscribers"))).status).toBe(404); expect(h.rows).not.toHaveBeenCalled();
});

it("exports the address on the venue consent, not the current profile address", async () => {
  const response = await GET(new Request("https://echo.test/admin/spirit-vault/audience?list=subscribers"));
  expect(h.rows.mock.calls[0][0].select.preference).toEqual({ select: { guest: { select: { displayName: true } } } });
  expect(await response.text()).toContain('"consented@example.com"');
});
