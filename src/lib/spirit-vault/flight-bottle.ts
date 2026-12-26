import { listingToVaultRecord, type VaultListingInput } from "./vault-payload";
import { usablePour } from "./availability";
import { curatedText } from "./transform";
import { tastingText } from "./tasting";
import type { MatPour } from "./echo-mat";
import { bestRecognition } from "./recognition";
import { makerSince } from "./maker-since";

export type GuestBottle = MatPour & {
  slug: string; category: string; proofN: number | null; body: number; flavor: Record<string, number>;
  menu: { priceUsd: number; pourSizeOz: number };
};

export function compactOrigin(distillery?: string | null, region?: string | null, country?: string | null) {
  const parts = [curatedText(distillery)?.split(/[;(]/)[0].trim(), curatedText(region) || curatedText(country)].filter(Boolean);
  return parts.join(" · ").slice(0, 80) || null;
}

export function bottleFromListing(listing: VaultListingInput): GuestBottle | null {
  const offer = listing.offers.find(o => o.isPrimary && usablePour({ priceUsd: o.priceUsd, pourSizeOz: o.pourSizeOz, availability: o.availability }));
  if (!offer) return null;
  const r = listingToVaultRecord({ ...listing, offers: [offer] });
  const d = listing.definition;
  const tasting = tastingText(r.tasting);
  const cleanTasting = { nose: curatedText(tasting.nose), palate: curatedText(tasting.palate), finish: curatedText(tasting.finish) };
  return {
    slug: listing.slug, name: String(r.name), category: String(r.cat), style: curatedText(r.style),
    proofN: r.proofN == null ? null : Number(r.proofN),
    proof: r.proofN != null ? `${r.proofN} proof` : curatedText(r.proof),
    age: curatedText(r.age) === "NAS" ? null : curatedText(r.age),
    origin: compactOrigin(d.distilleryName, d.region, d.country),
    body: Number(r.body) || 0, flavor: r.flavor as Record<string, number>, tasting: cleanTasting,
    itemNote: null, taste: curatedText(d.whyShort),
    topNotes: Array.isArray(r.topNotes) ? r.topNotes.flatMap(note => curatedText(note) ? [String(note)] : []) : [],
    recognition: bestRecognition(d.press), since: makerSince(listing.slug, d.distilleryName),
    menu: { priceUsd: Number(offer.priceUsd), pourSizeOz: Number(offer.pourSizeOz) },
  };
}
