import sharp from "sharp";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { resolveVaultAccess } from "@/lib/spirit-vault/vault-access";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  const q = new URL(req.url).searchParams,
    slug = q.get("slug"),
    version = q.get("v");
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const missing = () => new Response(null, { status: 404, headers });
  if (
    !restaurantId ||
    !slug ||
    !version ||
    !/^[a-z0-9-]{1,128}$/.test(slug) ||
    version.length > 100
  )
    return missing();
  const forbidden = () => new Response(null, { status: 403, headers });
  if (q.has("k")) return forbidden();
  const { userId } = await auth();
  if (
    !(
      await resolveVaultAccess({
        restaurantId,
        clerkUserId: userId,
      })
    ).allowed
  )
    return forbidden();
  const small = q.get("size") === "thumb";
  const row = await prisma.vaultFrontPhoto.findFirst({
    where: {
      restaurantId,
      version,
      listing: {
        restaurantId,
        slug,
        recordStatus: "PUBLISHED",
        publicationStatus: "PUBLISHED",
      },
    },
    select: { thumb: small, image: !small },
  });
  if (!row) return missing();
  // The opening shelf stands bottles shoulder to shoulder, so trim the empty backdrop around each one.
  if (q.get("size") === "shelf" && row.image) {
    const shelf = await sharp(await sharp(row.image).trim({ threshold: 14 }).toBuffer()).resize({ height: 480 }).webp({ quality: 80 }).toBuffer();
    return new Response(new Uint8Array(shelf), { headers: { ...headers, "Content-Type": "image/webp" } });
  }
  return new Response(new Uint8Array(small ? row.thumb : row.image), {
    headers: { ...headers, "Content-Type": "image/webp" },
  });
}
