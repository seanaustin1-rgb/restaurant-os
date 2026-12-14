/**
 * Read-only Echo shelf preview. Run with the approved venue environment.
 * npx tsx scripts/export-echo-shelf.ts <new-output-file>
 * Writes a new local file only. Review the diff before any website upload.
 */
import { PrismaClient } from "@prisma/client";
import { writeFileSync } from "node:fs";
import { publicShelf } from "../src/lib/spirit-vault/public-shelf";
async function main() {
  const tenant = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim(),
    output = process.argv[2];
  if (!tenant || !output)
    throw Error("Set SPIRIT_VAULT_RESTAURANT_ID and supply a new output path");
  const db = new PrismaClient();
  try {
    const rows = await db.venueSpirit.findMany({
      where: {
        restaurantId: tenant,
        recordStatus: "PUBLISHED",
        publicationStatus: "PUBLISHED",
      },
      select: {
        restaurantId: true,
        recordStatus: true,
        publicationStatus: true,
        definition: {
          select: {
            category: true,
            displayName: true,
            brand: true,
            expression: true,
          },
        },
      },
    });
    const shelf = publicShelf(tenant, rows);
    writeFileSync(output, JSON.stringify(shelf, null, 2) + "\n", {
      flag: "wx",
    });
    console.log("Public entries", shelf.spirits.length);
  } finally {
    await db.$disconnect();
  }
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
