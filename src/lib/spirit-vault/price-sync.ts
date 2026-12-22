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

const STOP = new Set(["the", "and", "of", "year", "yr", "oz", "pour", "whiskey", "whisky", "bourbon", "straight", "kentucky"]);
const tokens = (s: string) =>
  new Set(
    normalizeBottleName(s.replace(/['’]/g, "").replace(/\(.*?\)/g, " ").replace(/\d+(?:\.\d+)?\s*oz/gi, " "))
      .split(" ")
      .filter((t) => t && !STOP.has(t)),
  );
const sameKey = (a: string) => [...tokens(a)].sort().join(" ");

function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let both = 0;
  for (const t of a) if (b.has(t)) both++;
  return both / (a.size + b.size - both);
}

/**
 * Propose one Toast item per Vault pour. A pour's Toast item must match its size:
 * when a bottle has several Toast buttons, only the one naming the pour's ounces
 * (or the only one with no size) qualifies; otherwise it's "unsure". Never links a
 * Toast item to two pours. Nothing here writes — Sean approves the list.
 */
export function planLinks(offers: OfferRow[], free: ToastBottle[]): LinkProposal[] {
  const candidates = free.map((t) => ({ t, tok: tokens(t.name), key: sameKey(t.name), oz: toastPourOz(t.name) }));
  const used = new Set<string>();
  const out: LinkProposal[] = [];

  for (const o of offers) {
    const ot = tokens(o.bottle);
    const key = sameKey(o.bottle);
    const scored = candidates
      .filter((c) => !used.has(c.t.guid))
      .map((c) => ({ c, s: c.key === key ? 1 : similarity(ot, c.tok) }))
      .filter((x) => x.s >= 0.5)
      .sort((a, b) => b.s - a.s);
    const top = scored.length ? scored[0].s : 0;
    const best = scored.filter((x) => x.s === top);
    // Narrow to the right pour size when the bottle has several Toast buttons.
    const sized = best.filter((x) => x.c.oz === o.pourSizeOz);
    const unsized = best.filter((x) => x.c.oz == null);
    const pick = sized.length === 1 ? sized[0] : sized.length === 0 && unsized.length === 1 && best.length === 1 ? unsized[0] : null;

    if (!pick) {
      const hint = best[0]?.c.t;
      out.push({
        offerId: o.id,
        bottle: o.bottle,
        toastGuid: null,
        toastName: hint?.name ?? null,
        toastPrice: hint?.priceUsd ?? null,
        confidence: "unsure",
        note: !scored.length ? "no similar Toast item" : best.length > 1 ? `${best.length} Toast items tie; pick one` : "pour size unclear",
      });
      continue;
    }
    used.add(pick.c.t.guid);
    const second = scored.find((x) => x.c !== pick.c && x.s >= pick.s - 0.15 && x.c.key !== pick.c.key);
    out.push({
      offerId: o.id,
      bottle: o.bottle,
      toastGuid: pick.c.t.guid,
      toastName: pick.c.t.name,
      toastPrice: pick.c.t.priceUsd,
      confidence: pick.s === 1 && !second ? "exact" : "likely",
      note: second ? `close second: ${second.c.t.name}` : "",
    });
  }
  return out;
}
