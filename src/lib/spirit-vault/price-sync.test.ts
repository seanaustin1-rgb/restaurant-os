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

import { planLinks } from "./price-sync";

describe("planLinks", () => {
  const t = (name: string, guid: string, priceUsd = 12) => ({ name, guid, priceUsd, category: "Bourbon" });
  const o = (bottle: string, id = bottle) => ({
    id, toastItemGuid: null, pourSizeOz: 1.5, pourLabel: "1.5 oz pour", priceUsd: 10, bottle,
  });

  it("links an exact name match", () => {
    const [p] = planLinks([o("Eagle Rare 10 Year")], [t("Eagle Rare 10", "g1")]);
    expect(p).toMatchObject({ toastGuid: "g1", confidence: "exact" });
  });

  it("picks the Toast button for the pour's size", () => {
    const [p] = planLinks([o("Blanton's Original Single Barrel")], [
      t("Blantons Single Barrel 2oz", "big"),
      t("Blantons Single Barrel 1.5oz", "std"),
    ]);
    expect(p.toastGuid).toBe("std");
  });

  it("marks ties and size ambiguity as unsure, never guessing", () => {
    const [p] = planLinks([o("Herradura Reposado")], [t("Herradura Reposado", "a"), t("Herradura Reposado ", "b")]);
    expect(p).toMatchObject({ toastGuid: null, confidence: "unsure" });
  });

  it("never gives one Toast item to two pours", () => {
    const ps = planLinks([o("Tito's Handmade Vodka", "x"), o("Titos Vodka", "y")], [t("Titos Vodka", "g")]);
    expect(ps.filter((p) => p.toastGuid === "g")).toHaveLength(1);
  });

  it("reports no match when nothing is similar", () => {
    const [p] = planLinks([o("Haavaldsen Aquavit")], [t("Patron Silver", "g")]);
    expect(p).toMatchObject({ confidence: "unsure", note: "no similar Toast item" });
  });
});

describe("planLinks on real Echo naming", () => {
  const t = (name: string, guid: string) => ({ name, guid, priceUsd: 12, category: "" });
  const o = (bottle: string) => ({ id: bottle, toastItemGuid: null, pourSizeOz: 1.5, pourLabel: "1.5 oz pour", priceUsd: 10, bottle });

  it("ignores accents and typos (Añejo, Jepthra)", () => {
    const ps = planLinks([o("Casamigos Añejo"), o("Jeptha Creed 6 Year Wheated Bourbon")], [
      t("Casamigos Anejo", "ca"),
      t("Jepthra Creed Wheated", "jc"),
    ]);
    expect(ps.map((p) => p.toastGuid)).toEqual(["ca", "jc"]);
  });

  it("won't pair a reposado with an añejo or a rye with a bourbon", () => {
    const ps = planLinks([o("Herradura Reposado"), o("Old Forester Rye 100 Proof")], [
      t("Herradura, Anejo", "ha"),
      t("Old Forester 100 proof", "of"),
    ]);
    expect(ps[0].toastGuid).toBeNull();
    expect(ps[1].confidence).not.toBe("exact");
  });

  it("won't pair different ages", () => {
    const [p] = planLinks([o("Widow Jane 12 Year")], [t("Widow Jane 10 yr Bourbon", "wj")]);
    expect(p.toastGuid).toBeNull();
  });
});
