import { prisma } from "@/lib/prisma";
import { menuStaff } from "@/lib/spirit-vault/photo-staff.server";
import { notFound } from "next/navigation";
import Uploader from "./Uploader";
export const dynamic = "force-dynamic";
export default async function Photos() {
  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  if (!restaurantId || !(await menuStaff(restaurantId))) notFound();
  const venue = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { name: true },
  });
  const rows = await prisma.venueSpirit.findMany({
    where: { restaurantId },
    select: {
      slug: true,
      definition: {
        select: { displayName: true, brand: true, expression: true },
      },
      frontPhoto: { select: { version: true } },
    },
  }).catch((error: unknown) => {
    if ((error as { code?: string })?.code === "P2021") return null;
    throw error;
  });
  if (!rows) return <main className="p-5">Bottle photo storage is awaiting setup.</main>;
  const bottles = rows
    .map(({ slug, definition: d, frontPhoto }) => ({
      slug,
      name: d.displayName || [d.brand, d.expression].filter(Boolean).join(" "),
      version: frontPhoto?.version,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <main className="mx-auto max-w-xl p-5 text-cream">
      <p>{venue.name}</p>
      <h1 className="my-3 font-display text-3xl text-copper-soft">
        Bottle photos
      </h1>
      <Uploader bottles={bottles} />
    </main>
  );
}
