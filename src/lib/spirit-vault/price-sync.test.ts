import { describe, expect, it } from "vitest";
import { planPriceSync, toastPourOz, type OfferRow } from "./price-sync";
import type { ToastBottle } from "./toast-pull";

const offer = (o: Partial<OfferRow>): OfferRow => ({
  id: "o1",
  toastItemGuid: "g1",
  pourSizeOz: 2,
  pourLabel: "2 oz",
  priceUsd: 14,
  bottle: "Blanton's",
  ...o,
});
const toast = (t: Partial<ToastBottle>): ToastBottle => ({
  name: "Blantons 2oz",
  guid: "g1",
  priceUsd: 16,
  category: "Bourbon",
  ...t,
});

describe("planPriceSync", () => {
  it("proposes the Toast price when the GUID matches", () => {
    const p = planPriceSync([offer({})], [toast({})]);
    expect(p.changes).toEqual([
      { offerId: "o1", toastItemGuid: "g1", pourSizeOz: 2, bottle: "Blanton's", pour: "2 oz", vaultPrice: 14, toastPrice: 16, diff: 2 },
    ]);
  });

  it("counts equal prices as unchanged", () => {
    const p = planPriceSync([offer({ priceUsd: 16 })], [toast({})]);
    expect(p.changes).toHaveLength(0);
    expect(p.unchanged).toBe(1);
  });

  it("flags a pour-size mismatch instead of changing it", () => {
    const p = planPriceSync([offer({})], [toast({ name: "Blantons 1.5oz", priceUsd: 12 })]);
    expect(p.changes).toHaveLength(0);
    expect(p.pourMismatches[0]).toMatchObject({ offerPourOz: 2, toastPourOz: 1.5 });
  });

  it("lists unmatched rows without changing them", () => {
    const p = planPriceSync(
      [offer({ id: "a", toastItemGuid: null }), offer({ id: "b", toastItemGuid: "gone" })],
      [toast({ guid: "other" })],
    );
    expect(p.changes).toHaveLength(0);
    expect(p.noGuid.map((o) => o.id)).toEqual(["a"]);
    expect(p.guidNotInToast.map((o) => o.id)).toEqual(["b"]);
    expect(p.toastWithoutOffer.map((t) => t.guid)).toEqual(["other"]);
  });

  it("never proposes a price when Toast has none", () => {
    const p = planPriceSync([offer({})], [toast({ priceUsd: null })]);
    expect(p.changes).toHaveLength(0);
    expect(p.toastPriceMissing).toHaveLength(1);
  });
});

describe("toastPourOz", () => {
  it("reads pour sizes from Toast names", () => {
    expect(toastPourOz("Weller 12 2oz")).toBe(2);
    expect(toastPourOz("Weller 12 1.5 oz")).toBe(1.5);
    expect(toastPourOz("Weller 12")).toBeNull();
  });
});
