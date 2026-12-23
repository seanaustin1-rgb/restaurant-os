/**
 * Toast → Vault price sync: the pure diff (no DB, no network).
 * Used by scripts/spirit-vault-toast-price-sync.ts. Toast is the price source of
 * truth; this only ever proposes a new `priceUsd` for an offer whose Toast item
 * GUID matches and whose pour size agrees. Everything else is reported, not changed.
 */
import type { ToastBottle } from "./toast-pull";
import { normalizeBottleName } from "./toast-pull";

export interface OfferRow {
  id: string;
  toastItemGuid: string | null;
  pourSizeOz: number | null;
  pourLabel: string | null;
  priceUsd: number | null;
  bottle: string;
}

export interface PriceChange {
  offerId: string;
  toastItemGuid: string;
  pourSizeOz: number | null;
  bottle: string;
  pour: string;
  vaultPrice: number | null;
  toastPrice: number;
  diff: number | null;
}

export interface PourMismatch {
  offerId: string;
  bottle: string;
  offerPourOz: number | null;
  toastName: string;
  toastPourOz: number;
}

export interface PriceSyncPlan {
  changes: PriceChange[];
  unchanged: number;
  pourMismatches: PourMismatch[];
  noGuid: OfferRow[];
  guidNotInToast: OfferRow[];
  toastPriceMissing: OfferRow[];
  toastWithoutOffer: ToastBottle[];
}

/** Pour size written in a Toast item name ("Blanton's 2oz", "… 1.5 oz"), if any. */
export function toastPourOz(name: string): number | null {
  const m = name.match(/(\d+(?:\.\d+)?)\s*(?:oz|ounce)/i);
  return m ? Number(m[1]) : null;
}

const cents = (n: number) => Math.round(n * 100);

export function planPriceSync(offers: OfferRow[], toast: ToastBottle[]): PriceSyncPlan {
  const byGuid = new Map(toast.map((t) => [t.guid, t]));
  const matched = new Set<string>();
  const plan: PriceSyncPlan = {
    changes: [],
    unchanged: 0,
    pourMismatches: [],
    noGuid: [],
    guidNotInToast: [],
    toastPriceMissing: [],
    toastWithoutOffer: [],
  };

  for (const o of offers) {
    if (!o.toastItemGuid) {
      plan.noGuid.push(o);
      continue;
    }
    const t = byGuid.get(o.toastItemGuid);
    if (!t) {
      plan.guidNotInToast.push(o);
      continue;
    }
    matched.add(t.guid);
    if (t.priceUsd == null) {
      plan.toastPriceMissing.push(o);
      continue;
    }
    const tOz = toastPourOz(t.name);
    if (tOz != null && o.pourSizeOz != null && tOz !== o.pourSizeOz) {
      plan.pourMismatches.push({
        offerId: o.id,
        bottle: o.bottle,
        offerPourOz: o.pourSizeOz,
        toastName: t.name,
        toastPourOz: tOz,
      });
      continue;
    }
    if (o.priceUsd != null && cents(o.priceUsd) === cents(t.priceUsd)) {
      plan.unchanged++;
      continue;
    }
    plan.changes.push({
      offerId: o.id,
      toastItemGuid: t.guid,
      pourSizeOz: o.pourSizeOz,
      bottle: o.bottle,
      pour: o.pourLabel ?? (o.pourSizeOz != null ? `${o.pourSizeOz} oz` : "—"),
      vaultPrice: o.priceUsd,
      toastPrice: t.priceUsd,
      diff: o.priceUsd == null ? null : (cents(t.priceUsd) - cents(o.priceUsd)) / 100,
    });
  }

  plan.toastWithoutOffer = toast.filter((t) => !matched.has(t.guid));
  plan.changes.sort((a, b) => a.bottle.localeCompare(b.bottle));
  return plan;
}

// ── Linking: pair Vault pours that have no working Toast GUID with Toast items ──

export type LinkConfidence = "exact" | "likely" | "unsure";

export interface LinkProposal {
  offerId: string;
  bottle: string;
  toastGuid: string | null;
  toastName: string | null;
  toastPrice: number | null;
  confidence: LinkConfidence;
  note: string;
}

const STOP = new Set([
  "the", "and", "of", "year", "years", "yr", "yrs", "old", "oz", "pour", "whiskey", "whisky", "bourbon", "straight",
  "kentucky", "gin", "rum", "vodka", "tequila", "scotch", "irish", "amaro", "vermouth", "vermut", "aperitivo",
  "bitter", "spirit", "spirits", "original", "edition", "label",
]);
const tokens = (s: string): string[] =>
  normalizeBottleName(
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’]/g, "")
      .replace(/\(.*?\)/g, " ")
      .replace(/\d+(?:\.\d+)?\s*oz/gi, " ")
      .replace(/(\d+)\s*(?:yr|yrs|year|years)\b/gi, "$1 ")
      .replace(/\b(b\s*&\s*b|bnb|bib)\b/gi, " bottled in bond ")
      .replace(/\b(?:repo|resposado|respasado)\b/gi, "reposado")
      .replace(/\b(?:silver)\b/gi, "blanco")
      .replace(/\b(?:2x|double)\b/gi, "double"),
  )
    .split(" ")
    .filter((t) => t && !STOP.has(t) && t !== "in" && t !== "bottled" && t !== "bond" ? true : t === "bond");
const STYLE = ["blanco", "reposado", "anejo", "cristalino", "rye"];
const sameKey = (a: string) => [...new Set(tokens(a))].sort().join(" ");

function lev1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
/** Same word, allowing a one-letter typo ("Jepthra"/"Jeptha") or a shortened word. */
function tokEq(a: string, b: string): boolean {
  if (a === b) return true;
  if (/^\d+$/.test(a) || /^\d+$/.test(b)) return false;
  if (a.length >= 5 && b.length >= 5 && lev1(a, b)) return true;
  return a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a));
}

/** 0–1 similarity; 0 when brands differ or the age statements disagree. */
function score(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  if (!b.slice(0, 2).some((t) => tokEq(t, a[0])) && !a.slice(0, 2).some((t) => tokEq(t, b[0]))) return 0;
  const na = a.filter((t) => /^\d+$/.test(t)), nb = b.filter((t) => /^\d+$/.test(t));
  if (na.length && nb.length && !na.some((n) => nb.includes(n))) return 0;
  // Style words must agree: a reposado is not an añejo, a rye is not a bourbon.
  let style = 1;
  for (const w of STYLE) {
    const ia = a.includes(w), ib = b.includes(w);
    if (ia !== ib) style *= 0.7;
  }
  const sa = STYLE.filter((w) => a.includes(w)), sb = STYLE.filter((w) => b.includes(w));
  if (sa.length && sb.length && !sa.some((w) => sb.includes(w))) return 0;
  const shared = a.filter((t) => b.some((u) => tokEq(t, u))).length;
  const contain = shared / Math.min(a.length, b.length);
  const jac = shared / (a.length + b.length - shared);
  return (0.6 * contain + 0.4 * jac) * style;
}

export function planLinks(offers: OfferRow[], free: ToastBottle[]): LinkProposal[] {
  const cands = free.map((t) => ({ t, tok: tokens(t.name), key: sameKey(t.name), oz: toastPourOz(t.name) }));
  const pairs: { o: number; c: number; s: number }[] = [];
  offers.forEach((o, oi) => {
    const ot = tokens(o.bottle), key = sameKey(o.bottle);
    cands.forEach((c, ci) => {
      if (c.oz != null && o.pourSizeOz != null && c.oz !== o.pourSizeOz) return;
      const s = c.key === key ? 1 : score(ot, c.tok);
      if (s >= 0.5) pairs.push({ o: oi, c: ci, s });
    });
  });
  // Best pairs first across the whole list, so one bottle can't steal another's match.
  pairs.sort((a, b) => b.s - a.s);
  const takenO = new Map<number, { c: number; s: number }>(), takenC = new Set<number>();
  const bestFor = new Map<number, { c: number; s: number }[]>();
  for (const p of pairs) (bestFor.get(p.o) ?? bestFor.set(p.o, []).get(p.o)!).push(p);
  for (const p of pairs) {
    if (takenO.has(p.o) || takenC.has(p.c)) continue;
    const rivals = (bestFor.get(p.o) ?? []).filter((x) => x.c !== p.c && !takenC.has(x.c) && x.s === p.s);
    if (rivals.length) continue; // a true tie: leave it for Sean
    takenO.set(p.o, p);
    takenC.add(p.c);
  }
  return offers.map((o, oi) => {
    const hit = takenO.get(oi);
    if (!hit) {
      const opts = (bestFor.get(oi) ?? []).filter((x) => !takenC.has(x.c));
      const hint = opts[0] ? cands[opts[0].c].t : null;
      return {
        offerId: o.id,
        bottle: o.bottle,
        toastGuid: null,
        toastName: hint?.name ?? null,
        toastPrice: hint?.priceUsd ?? null,
        confidence: "unsure" as const,
        note: !(bestFor.get(oi) ?? []).length
          ? "no similar Toast item"
          : opts.length > 1 && opts[1].s === opts[0].s
            ? `${opts.filter((x) => x.s === opts[0].s).length} Toast items tie; pick one`
            : "best match already used by another bottle",
      };
    }
    const t = cands[hit.c].t;
    const runnerUp = (bestFor.get(oi) ?? []).find((x) => x.c !== hit.c && x.s >= hit.s - 0.1);
    return {
      offerId: o.id,
      bottle: o.bottle,
      toastGuid: t.guid,
      toastName: t.name,
      toastPrice: t.priceUsd,
      confidence: hit.s === 1 && !runnerUp ? ("exact" as const) : hit.s >= 0.75 ? ("likely" as const) : ("unsure" as const),
      note: runnerUp ? `close second: ${cands[runnerUp.c].t.name}` : hit.s < 0.75 ? "weak match; check it" : "",
    };
  });
}
