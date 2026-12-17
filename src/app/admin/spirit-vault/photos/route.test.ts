import { beforeEach, it, expect, vi } from "vitest";
import sharp from "sharp";
import { POST } from "./upload/route";
import { GET } from "@/app/vault/photo/route";
const m = vi.hoisted(() => ({
  staff: vi.fn(),
  access: vi.fn(),
  lookup: vi.fn(),
  read: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    venueSpirit: { findUnique: m.lookup },
    vaultFrontPhoto: {
      findFirst: m.read,
      create: m.create,
      updateMany: m.update,
    },
  },
}));
vi.mock("@/lib/spirit-vault/printed-menu.server", () => ({
  menuStaff: m.staff,
}));
vi.mock("@/lib/spirit-vault/vault-access", () => ({
  resolveVaultAccess: m.access,
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: null }),
}));
const host = "https://www.outfrontdata.com";
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo");
  m.staff.mockResolvedValue({ restaurantId: "echo", userId: "operator" });
  m.lookup.mockResolvedValue({ id: "a", frontPhoto: null });
});
async function upload(replace = "", origin = host, invalid = false) {
  const bytes = invalid
    ? Buffer.from("no")
    : await sharp({
        create: { width: 10, height: 15, channels: 3, background: "red" },
      })
        .jpeg()
        .toBuffer();
  return POST(
    new Request(host + "/admin/spirit-vault/photos/upload?slug=rye" + replace, {
      method: "POST",
      headers: {
        origin,
        "x-vault-photo": "front",
        "content-type": "image/jpeg",
        "content-length": String(bytes.length),
      },
      body: new Uint8Array(bytes),
    }),
  );
}
it("checks origin and staff venue before lookup", async () => {
  expect((await upload("", "https://example.org")).status).toBe(403);
  m.staff
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ restaurantId: "other" });
  expect((await upload()).status).toBe(403);
  expect((await upload()).status).toBe(403);
  expect(m.lookup).not.toHaveBeenCalled();
});
it("requires an exact venue slug and real JPEG", async () => {
  m.lookup.mockResolvedValueOnce(null);
  expect((await upload()).status).toBe(404);
  expect((await upload("", host, true)).status).toBe(422);
  expect(m.create).not.toHaveBeenCalled();
});
it("creates a re-encoded front and thumbnail bound to the venue", async () => {
  expect((await upload()).status).toBe(200);
  expect(m.lookup.mock.calls[0][0].where.restaurantId_slug).toEqual({
    restaurantId: "echo",
    slug: "rye",
  });
  const { data } = m.create.mock.calls[0][0];
  expect(data).toMatchObject({
    venueSpiritId: "a",
    restaurantId: "echo",
    uploadedBy: "operator",
  });
  expect(await sharp(data.image).metadata()).toMatchObject({
    width: 960,
    height: 1440,
    format: "webp",
  });
  expect(await sharp(data.thumb).metadata()).toMatchObject({
    width: 180,
    height: 270,
    format: "webp",
  });
});
it("prevents stale replacements even for simultaneous edits", async () => {
  m.lookup.mockResolvedValue({ id: "a", frontPhoto: { version: "prev" } });
  expect((await upload()).status).toBe(409);
  m.update.mockResolvedValue({ count: 0 });
  expect((await upload("&replace=prev")).status).toBe(409);
  expect(m.update.mock.calls[0][0].where).toEqual({
    venueSpiritId: "a",
    restaurantId: "echo",
    version: "prev",
  });
});
it("requires guest access and only reads published venue thumbnails", async () => {
  const req = new Request(host + "/vault/photo?slug=rye&v=test&size=thumb");
  m.access
    .mockResolvedValueOnce({ allowed: false })
    .mockResolvedValue({ allowed: true });
  expect((await GET(req)).status).toBe(404);
  expect(m.read).not.toHaveBeenCalled();
  m.read.mockResolvedValue({ thumb: Buffer.from("photo") });
  expect(await (await GET(req)).text()).toBe("photo");
  expect(m.read.mock.calls[0][0]).toMatchObject({
    where: {
      restaurantId: "echo",
      version: "test",
      listing: {
        slug: "rye",
        restaurantId: "echo",
        recordStatus: "PUBLISHED",
        publicationStatus: "PUBLISHED",
      },
    },
    select: { thumb: true, image: false },
  });
});
