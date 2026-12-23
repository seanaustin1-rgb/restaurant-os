import { menuFlight } from "./flight-pricing";

export const flavors = [
  {
    label: "Sweet & rich",
    hint: "Vanilla, caramel, honey",
    pattern:
      /vanilla|caramel|honey|toffee|brown sugar|butterscotch|molasses|chocolate|cocoa/i,
  },
  {
    label: "Bright & fruity",
    hint: "Orange, apple, berries",
    pattern:
      /fruit|citrus|orange|lemon|lime|apple|pear|cherry|berr|peach|grape|plum|raisin|pineapple/i,
  },
  {
    label: "Warm & spicy",
    hint: "Cinnamon, pepper, clove",
    pattern: /spic|cinnamon|pepper|clove|nutmeg|ginger/i,
  },
  {
    label: "Smoky & earthy",
    hint: "Smoke, peat, char",
    pattern: /smok|peat|charred|earth|campfire|ash\b|tobacco/i,
  },
  {
    label: "Fresh & herbal",
    hint: "Mint, herbs, pine",
    pattern:
      /mint|herb|pine\b|juniper|grassy|floral|botanical|anise|eucalyptus/i,
  },
  { label: "Surprise me", hint: "Try a little variety", pattern: null },
];
export const families = [
  { label: "Any spirit", pattern: /.*/ },
  {
    label: "Whiskey",
    pattern:
      /bourbon|whisk|rye|malt|scotch|irish|canadian|japanese|tennessee|blended/i,
  },
  { label: "Tequila & mezcal", pattern: /agave|tequila|mezcal/i },
  { label: "Rum", pattern: /rum/i },
  { label: "Gin & vodka", pattern: /gin|vodka/i },
  { label: "Aperitifs & more", pattern: /amaro|aperitivo|vermouth|digestivo/i },
];
/** Browse order for the builder's list: whiskey first, then the family chips in order. */
export function byFamily<T extends { category: string }>(bottles: T[]): T[] {
  const rank = (b: T) => {
    const i = families.slice(1).findIndex((f) => f.pattern.test(b.category));
    return i < 0 ? families.length : i;
  };
  return [...bottles].sort((a, b) => rank(a) - rank(b));
}
type Choice = {
  slug: string;
  category: string;
  style: string | null;
  topNotes: string[];
  menu: { priceUsd: number; pourSizeOz: number };
};
function matchesChoice(b: Choice, flavor: number, family: number) {
  const pattern = flavors[flavor].pattern;
  return (
    families[family].pattern.test(b.category) &&
    (!pattern || b.topNotes.some((note) => pattern.test(note)))
  );
}

// Only offer bottles that leave enough room to finish the filtered lineup.
export function guidedOptions<T extends Choice>(
  pool: T[],
  fixed: T[],
  flavor: number,
  family: number,
  count: number,
  cap: number,
) {
  const needed = count - fixed.length - 1;
  if (needed < 0) return [];
  const options = pool.filter(
    (b) =>
      !fixed.some((p) => p.slug === b.slug) && matchesChoice(b, flavor, family),
  );
  if (options.length <= needed) return [];
  if (!cap) return options;
  const cheapest = [...options]
    .sort(
      (a, b) =>
        a.menu.priceUsd / a.menu.pourSizeOz -
        b.menu.priceUsd / b.menu.pourSizeOz,
    )
    .slice(0, needed + 1);
  return options.filter(
    (b) =>
      menuFlight(
        [...fixed, b, ...cheapest.filter((p) => p !== b).slice(0, needed)].map(
          (p) => p.menu,
        ),
      ).total <= cap,
  );
}

export function suggestFlight<T extends Choice>(
  pool: T[],
  fixed: T[],
  flavor: number,
  family: number,
  count: number,
  cap: number,
  offset = 0,
) {
  const pattern = flavors[flavor].pattern;
  const matches = (b: T) => b.topNotes.filter((n) => pattern?.test(n));
  const cost = (b: T) => b.menu.priceUsd / b.menu.pourSizeOz;
  const eligible = pool.filter(
    (b) =>
      !fixed.some((p) => p.slug === b.slug) && matchesChoice(b, flavor, family),
  );
  const ranked = eligible.map((b, i) => ({
    b,
    i,
    score: matches(b).length,
    order: (i - (offset % eligible.length) + eligible.length) % eligible.length,
  }));
  const picked = [...fixed];
  const total = (a: T[]) => menuFlight(a.map((b) => b.menu)).total;
  while (picked.length < count) {
    const rest = ranked.filter((r) => !picked.includes(r.b));
    const needed = count - picked.length - 1;
    if (rest.length <= needed) return null;
    const cheapest = rest.map((r) => r.b).sort((a, b) => cost(a) - cost(b));
    const rank = (r: (typeof ranked)[number]) =>
      r.score +
      Number(!picked.some((p) => p.style === r.b.style)) +
      Number(!picked.some((p) => p.category === r.b.category));
    const next = rest
      .sort((a, b) => rank(b) - rank(a) || a.order - b.order)
      .find(
        ({ b }) =>
          !cap ||
          total([
            ...picked,
            b,
            ...cheapest.filter((x) => x !== b).slice(0, needed),
          ]) <= cap,
      );
    if (!next) return null;
    picked.push(next.b);
  }
  return {
    picked,
    total: total(picked),
    reasons: picked.map((b, i) =>
      i < fixed.length
        ? "Your pick"
        : (pattern ? matches(b) : b.topNotes).slice(0, 2).join(" · ") ||
          b.category,
    ),
  };
}

// A starting suggestion, never a substitute for the guest's explicit ordering.
export function tastingOrder<T extends { body: number; proofN: number | null; flavor: Record<string, number> }>(pours: T[]): T[] {
  return [...pours].sort((a, b) => Number((a.flavor.Smoke || 0) >= 6) - Number((b.flavor.Smoke || 0) >= 6)
    || a.body - b.body || (a.proofN ?? 0) - (b.proofN ?? 0));
}
