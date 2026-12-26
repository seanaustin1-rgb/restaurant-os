/** Picks the one award or score worth printing beside a pour. */
/** `title` is the headline ("93 Points"); `detail` is the credit line under it. */
export type Recognition = { title: string; detail: string };
type Press = { title?: string | null; source?: string | null; date?: string | null; verified?: boolean | null };

// Same bar as Why We Carry It: verified, dated, no bronze, nothing under 88 points.
function rank(title: string): number {
  if (/bronze/i.test(title)) return 0;
  const score = Number(title.match(/\b(\d{2,3})\s*points?\b/i)?.[1] ?? NaN);
  if (score < 88) return 0;
  if (/world['’]s best/i.test(title)) return 100;
  if (/\b(platinum|master medal|double gold|best (in|of))\b/i.test(title)) return 90;
  if (score >= 95) return 85;
  if (/\bgold\b/i.test(title)) return 80;
  if (score >= 88) return score - 20;
  if (/\bsilver\b/i.test(title)) return 65;
  return 0;
}

/** Takes the stored press JSON as is; anything that is not a list of entries gives null. */
export function bestRecognition(press: unknown): Recognition | null {
  const best = (Array.isArray(press) ? press as (Press | null)[] : []).filter((p): p is Press => !!p && typeof p === "object")
    .flatMap((p) => {
      const year = String(p.date ?? "").match(/^\d{4}/)?.[0];
      const title = p.title?.trim(), source = p.source?.replace(/\s*\(.*\)\s*$/, "").trim();
      return p.verified && year && title && source ? [{ title, source, year, rank: rank(title) }] : [];
    })
    .filter((p) => p.rank > 0)
    .sort((a, b) => b.rank - a.rank || b.year.localeCompare(a.year))[0];
  if (!best) return null;
  const [title, ...rest] = best.title.replaceAll("'", "’").replace(/\s*\(([^)]*)\)/, " · $1").split(" · ");
  const extra = rest.join(" · ");
  const credit = new RegExp(`\\b${best.year}\\b(?!-)`).test(extra) ? best.source : `${best.source}, ${best.year}`;
  return { title, detail: extra ? `${extra} · ${credit}` : credit };
}
