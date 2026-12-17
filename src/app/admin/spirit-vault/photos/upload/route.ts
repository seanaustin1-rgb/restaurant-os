import { prisma } from "@/lib/prisma";
import { menuStaff } from "@/lib/spirit-vault/printed-menu.server";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
export const runtime = "nodejs";
export async function POST(req: Request) {
  const fail = (error: string, status: number) =>
    Response.json({ error }, { status });
  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  if (
    !restaurantId ||
    req.headers.get("origin") !== new URL(req.url).origin ||
    req.headers.get("x-vault-photo") !== "front"
  )
    return fail("Access denied", 403);
  const staff = await menuStaff(restaurantId);
  if (!staff || staff.restaurantId !== restaurantId)
    return fail("Staff sign-in required", 403);
  const q = new URL(req.url).searchParams,
    slug = q.get("slug"),
    version = q.get("replace");
  if (!slug || !/^[a-z0-9-]{1,128}$/.test(slug))
    return fail("Unknown bottle ID", 400);
  const length = Number(req.headers.get("content-length"));
  if (
    !length ||
    length > 3000000 ||
    req.headers.get("content-type") !== "image/jpeg"
  )
    return fail("Choose a JPEG up to 3 MB", 413);
  const bottle = await prisma.venueSpirit.findUnique({
    where: { restaurantId_slug: { restaurantId, slug } },
    select: { id: true, frontPhoto: { select: { version: true } } },
  });
  if (!bottle) return fail("Bottle not found in this Vault", 404);
  if ((bottle.frontPhoto?.version ?? null) !== version)
    return fail("Photo changed. Reload to review.", 409);
  let image: Buffer, thumb: Buffer;
  try {
    const bytes = Buffer.from(await req.arrayBuffer());
    if (bytes.length !== length) throw Error();
    const src = sharp(bytes, { limitInputPixels: 25000000, failOn: "error" });
    if ((await src.metadata()).format !== "jpeg") throw Error();
    image = await src
      .rotate()
      .resize(960, 1440, { fit: "contain", background: "#151d1c" })
      .webp({ quality: 90 })
      .toBuffer();
    thumb = await sharp(image)
      .resize(180, 270)
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    return fail("Invalid or oversized JPEG", 422);
  }
  const data = {
    image,
    thumb,
    uploadedBy: staff.userId,
    version: randomUUID(),
  };
  const where = { restaurantId, venueSpiritId: bottle.id };
  try {
    if (version) {
      const r = await prisma.vaultFrontPhoto.updateMany({
        where: { ...where, version },
        data,
      });
      if (!r.count) return fail("Another photo was saved. Refresh.", 409);
    } else
      await prisma.vaultFrontPhoto.create({
        data: { ...where, ...data },
        select: { version: true },
      });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      return fail("Photo already exists. Refresh.", 409);
    return fail("Upload failed. Retry.", 503);
  }
  return Response.json({ version: data.version });
}
