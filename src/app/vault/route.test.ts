import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findMany: vi.fn(),
  cookieGet: vi.fn(),
  config: vi.fn(),
  photos: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    moduleConfig: { findUnique: h.config },
    vaultFrontPhoto: { findMany: h.photos },
    venueSpirit: {
      findMany: h.findMany,
    },
  },
}));

vi.mock("next/headers", () => ({
  cookies: () => ({ get: h.cookieGet }),
}));

// Public route: signed-out guest. Membership branch is only reached with a userId.
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => Promise.resolve({ userId: null }),
}));

function req(url: string): unknown {
  return { url };
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "rest_demo");
  vi.stubEnv("SPIRIT_VAULT_DAY_SECRET", "");
  vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "false");
  h.findMany.mockResolvedValue([]);
  h.photos.mockResolvedValue([]);
  h.cookieGet.mockReturnValue(undefined);
});

describe("GET /vault", () => {
  it("always queries only guest-visible published listings", async () => {
    const { GET } = await import("./route");

    await (GET as unknown as (r: unknown) => Promise<Response>)(req("https://example.test/vault?review=1"));

    expect(h.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          restaurantId: "rest_demo",
          recordStatus: "PUBLISHED",
          publicationStatus: "PUBLISHED",
        }),
      }),
    );
  });

  it.each(["", "s3cr3t"])("serves only the public landing without a credential (gate secret: %j)", async secret => {
    vi.stubEnv("SPIRIT_VAULT_DAY_SECRET", secret);
    const { GET } = await import("./route");

    const res = await (GET as unknown as (r: unknown) => Promise<Response>)(req("https://example.test/vault"));

    // Public page reads bottle names only: never offers/prices.
    expect(h.findMany).toHaveBeenCalledTimes(1);
    const arg = h.findMany.mock.calls[0][0];
    expect(arg.select).toBeDefined();
    expect(arg.include).toBeUndefined();
    expect(JSON.stringify(arg.select)).not.toMatch(/offer|price/i);
    const html = await res.text();
    expect(html).toContain("Already at the bar?");
    expect(html).not.toContain('id="vaultShare"');
    expect(html).not.toContain("Tip ");
  });

  it("redirects legacy ?k links to the QR entry before serving any data", async () => {
    vi.stubEnv("SPIRIT_VAULT_DAY_SECRET", "s3cr3t");
    const { todayCode } = await import("@/lib/spirit-vault/day-code");
    const { GET } = await import("./route");

    const res = await (GET as unknown as (r: unknown) => Promise<Response>)(
      req(`https://example.test/vault?k=${todayCode()}`),
    );

    // Never serves the Vault on a code-bearing URL: hands off to /v/<code>.
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`https://example.test/v/${todayCode()}`);
    expect(h.findMany).not.toHaveBeenCalled();
  });

  it("unlocked Vault shares only the clean public landing URL", async () => {
    vi.stubEnv("SPIRIT_VAULT_DAY_SECRET", "s3cr3t");
    const { todayCode } = await import("@/lib/spirit-vault/day-code");
    h.cookieGet.mockImplementation(name => name === "sv_day" ? { value: todayCode() } : undefined);
    const { GET } = await import("./route");
    const res = await (GET as unknown as (r: unknown) => Promise<Response>)(req("https://example.test/vault"));
    const html = await res.text();
    expect(html).toContain('id="vaultShare"');
    expect(html).toContain("Find your pour");
    expect(html).toContain("const PUBLIC_VAULT_URL = 'https://www.outfrontdata.com/vault';");
    expect(html).not.toMatch(/share\([^)]*location\.href/);
  });
});

it("offers the reveal on a verified day-code landing without needing visit accounts", async () => {
  vi.stubEnv("SPIRIT_VAULT_DAY_SECRET", "secret");
  const { todayCode } = await import("@/lib/spirit-vault/day-code");
  h.cookieGet.mockImplementation(name => name === "sv_day" ? { value: todayCode() }
    : name === "sv_reveal_entry" ? { value: "1" } : undefined);
  h.config.mockResolvedValue({ settings: { spiritVault: { featuredSlug: "feature" } } });
  const slugs = ["feature", ...Array.from({ length: 23 }, (_, i) => "b" + i), "no-photo"];
  h.findMany.mockResolvedValue(slugs.map(slug => ({ id: slug, slug, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED",
    definition: { slug, brand: slug, displayName: "Rye " + slug, category: "Rye" }, offers: [] })));
  h.photos.mockResolvedValue(slugs.slice(0, 24).map(slug => ({ venueSpiritId: slug, version: "photo-" + slug })));
  const { GET } = await import("./route");
  const response = await GET(new Request("https://example.test/vault"));
  const html = await response.text();
  expect(html).toContain('{"slug":"feature","name":"Rye feature","photo":"photo-feature"}');
  expect(html).toContain('],"feature","rest_demo:');
  expect(html).not.toContain('"slug":"no-photo","name":"Rye no-photo","photo"');
  expect(h.config).toHaveBeenCalledWith(expect.objectContaining({ where: {
    restaurantId_moduleKey: { restaurantId: "rest_demo", moduleKey: "spiritVault" },
  } }));
});
