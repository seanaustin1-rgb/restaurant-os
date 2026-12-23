import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ access: vi.fn(), photo: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: null }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { vaultFrontPhoto: { findFirst: h.photo } } }));
vi.mock("@/lib/spirit-vault/vault-access", () => ({ resolveVaultAccess: h.access }));
import { GET } from "./route";

const url = "https://example.test/vault/photo?slug=sample-rye&v=1";
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo");
});
afterEach(() => vi.unstubAllEnvs());

it("never accepts or redirects a photo URL with a legacy credential", async () => {
  const response = await GET(new Request(url + "&k=TESTCODE"));
  expect(response.status).toBe(403);
  expect(response.headers.get("location")).toBeNull();
  expect(await response.text()).toBe("");
  expect(h.access).not.toHaveBeenCalled();
  expect(h.photo).not.toHaveBeenCalled();
});

it("requires a venue access grant before reading published photos", async () => {
  h.access.mockResolvedValueOnce({ allowed: false });
  expect((await GET(new Request(url))).status).toBe(403);
  expect(h.photo).not.toHaveBeenCalled();
  h.access.mockResolvedValueOnce({ allowed: true });
  h.photo.mockResolvedValueOnce({ image: new Uint8Array([1, 2, 3]) });
  const response = await GET(new Request(url));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(h.access).toHaveBeenCalledWith({ restaurantId: "echo", clerkUserId: null });
  expect(h.photo).toHaveBeenCalledWith(expect.objectContaining({
    where: { restaurantId: "echo", version: "1", listing: {
      restaurantId: "echo", slug: "sample-rye", recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED",
    } },
  }));
});

it("trims the shelf size to the bottle itself", async () => {
  const image = await sharp({ create: { width: 960, height: 1440, channels: 3, background: "#151d1c" } })
    .composite([{ input: { create: { width: 400, height: 1200, channels: 3, background: "#c08040" } } }]).webp({ quality: 90 }).toBuffer();
  h.access.mockResolvedValue({ allowed: true });
  h.photo.mockResolvedValue({ image: new Uint8Array(image) });
  const response = await GET(new Request(url + "&size=shelf"));
  const out = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  expect([out.format, out.height]).toEqual(["webp", 480]);
  expect(Math.abs(out.width! - 160)).toBeLessThanOrEqual(2);
  h.access.mockResolvedValue({ allowed: false });
  expect((await GET(new Request(url + "&size=shelf"))).status).toBe(403);
});
