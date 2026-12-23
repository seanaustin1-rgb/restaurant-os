
export const REVEAL_COOKIE = "sv_reveal_entry";
export const POUR_AXES = ["Sweet", "Oak", "Spice", "Fruit", "Smoke", "Earth", "Herbal"] as const;
export type PourAxis = typeof POUR_AXES[number];
export type GuideBottle = {
  slug: string; name: string; category: string; recordStatus: string; publicationStatus: string;
  available: boolean; flavor: Record<string, number>;
};
export function toggleFlavor(picks: string[], axis: string, axes: readonly string[]): string[] {
  if (!axes.includes(axis)) return picks;
  if (picks.includes(axis)) return picks.filter(pick => pick !== axis);
  return picks.length < 3 ? picks.concat(axis) : picks;
}
export function rankPours(bottles: GuideBottle[], picks: string[], axes: readonly string[]): GuideBottle[] {
  const selected = [...new Set(picks)].filter(pick => axes.includes(pick)).slice(0, 3);
  if (!selected.length) return [];
  const score = (bottle: GuideBottle) => selected.reduce((sum, axis) =>
    sum + Math.max(0, Math.min(10, Number(bottle.flavor?.[axis]) || 0)), 0);
  return bottles.filter(bottle => bottle.available &&
      bottle.recordStatus === "PUBLISHED" && bottle.publicationStatus === "PUBLISHED")
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name, "en") || a.slug.localeCompare(b.slug))
    .slice(0, 3);
}
export function readVaultExperience(settings: unknown) {
  const outer = settings && typeof settings === "object" ? settings as { spiritVault?: unknown } : {};
  const inner = outer.spiritVault && typeof outer.spiritVault === "object"
    ? outer.spiritVault as { featuredSlug?: unknown; allocatedSlugs?: unknown } : {};
  return {
    featuredSlug: typeof inner.featuredSlug === "string" ? inner.featuredSlug : null,
    allocatedSlugs: Array.isArray(inner.allocatedSlugs) ? inner.allocatedSlugs.filter((slug): slug is string => typeof slug === "string") : [],
  };
}
export function chooseKey<T extends { slug: string }>(bottles: T[], feature: string | null, allocated: string[], random = Math.random): T | undefined {
  const featured = bottles.find(bottle => bottle.slug === feature);
  const marked = bottles.filter(bottle => allocated.includes(bottle.slug));
  const pool = marked.length ? marked : bottles;
  return featured ?? pool[Math.floor(random() * pool.length)];
}

export function whiskeyFirst<T extends { category: string }>(bottles: readonly T[]): T[] {
  const whiskey = /whisk(?:e)?y|bourbon|\brye\b|scotch|irish|japanese|canadian|tennessee|single malt|^blended$/i;
  return [...bottles.filter(bottle => whiskey.test(bottle.category)),
    ...bottles.filter(bottle => !whiskey.test(bottle.category))];
}

export function shortenBottleLabel(name: string, fits: (word: string) => boolean): string {
  // The first word is the brand, so it always stays; drop asides and any later word too wide.
  const [brand, ...rest] = name.replace(/\([^)]*\)/g, " ").trim().split(/\s+/);
  return [brand, ...rest.filter(word => fits(word)).slice(0, 2)].join(" ");
}
