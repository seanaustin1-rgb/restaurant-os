/**
 * Toast → Vault price sync: the pure diff (no DB, no network).
 * Used by scripts/spirit-vault-toast-price-sync.ts. Toast is the price source of
 * truth; this only ever proposes a new `priceUsd` for an offer whose Toast item
 * GUID matches and whose pour size agrees. Everything else is reported, not changed.
 */
import type { ToastBottle } from "./toast-pull";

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
