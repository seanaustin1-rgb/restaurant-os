// Tasting-note helpers shared by the admin save action and its tests.
// Kept out of the "use server" actions file, which may only export async functions.

export type TastingText = { nose: string | null; palate: string | null; finish: string | null };

function clean(v: unknown): string | null {
  const t = typeof v === "string" ? v.trim() : "";
  return t === "" ? null : t;
}

export function tastingText(v: unknown): TastingText {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { nose: clean(o.nose), palate: clean(o.palate), finish: clean(o.finish) };
}

/** The venue tasting override to store: null when the operator left it blank or
 *  it matches the shared published note (so future research updates still flow). */
export function tastingOverride(input: unknown, published: unknown): TastingText | null {
  const t = tastingText(input);
  if (!t.nose && !t.palate && !t.finish) return null;
  const p = tastingText(published);
  if (t.nose === p.nose && t.palate === p.palate && t.finish === p.finish) return null;
  return t;
}
