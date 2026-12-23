/** Public Echo list. Never copy price, notes, IDs or arbitrary database fields into the result. */
const groups: Record<string, string> = {
  Bourbon: "bourbon",
  Rye: "american",
  "American Whiskey": "american",
  Tennessee: "american",
  "American Single Malt": "american",
  Scotch: "scotch",
  Irish: "irish",
  Japanese: "scotch",
  Canadian: "scotch",
  Blended: "scotch",
  Agave: "agave",
  Rum: "rum",
  Gin: "gin",
  Vodka: "vodka",
  Amaro: "amari",
  Aperitivo: "amari",
  Vermouth: "amari",
  Digestivo: "amari",
  "Dessert Whiskey": "dessert",
  "Flavored Whiskey": "dessert",
};
type Listing = {
  restaurantId: string;
  recordStatus: string;
  publicationStatus: string;
  definition: {
    category: string;
    displayName: string | null;
    brand: string;
    expression: string | null;
  };
};
export function publicShelf(tenant: string, rows: Listing[]) {
  if (!tenant.trim()) throw Error("Missing venue");
  const spirits = rows
    .filter(
      (r) =>
        r.restaurantId === tenant &&
        r.recordStatus === "PUBLISHED" &&
        r.publicationStatus === "PUBLISHED",
    )
    .map(({ definition: d }) => {
      const sub = d.category.trim();
      const cat = Object.prototype.hasOwnProperty.call(groups, sub)
        ? groups[sub]
        : null;
      const name =
        d.displayName?.trim() ||
        [d.brand, d.expression].filter(Boolean).join(" ").trim();
      if (!cat || !name || /^pending/i.test(name))
        throw Error("Review shelf mapping for " + sub + " / " + name);
      return { cat, sub, name };
    });
  if (!spirits.length)
    throw Error("Empty shelf. Keep the previous public list.");
  return {
    spirits: spirits.sort(
      (a, b) =>
        a.sub.localeCompare(b.sub, "en") || a.name.localeCompare(b.name, "en"),
    ),
  };
}
