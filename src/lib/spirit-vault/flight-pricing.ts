import type { Prisma } from "@prisma/client";

export const FLIGHT_POUR_SIZE_OZ = 0.75;
export const FLIGHT_PRICING_FORMULA_VERSION = "menu_075oz_15pct_ceil050_v4";

export interface PriceableFlightPour {
  id: string;
  venueSpiritId: string;
  priceUsd: Prisma.Decimal | number | string | null;
  pourSizeOz: Prisma.Decimal | number | string | null;
}

export interface FlightPricingLine {
  venueSpiritId: string;
  spiritPourId: string;
  linePriceUsd: number;
}

export interface FlightPricingResult {
  formulaVersion: string;
  totalPriceUsd: number;
  lines: FlightPricingLine[];
}

function decimalToNumber(
  v: Prisma.Decimal | number | string | null,
): number | null {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v.toString());
  return Number.isFinite(n) ? n : null;
}

export function flightSize(_count: number): number {
  return FLIGHT_POUR_SIZE_OZ;
}

export function ozLabel(oz: number) {
  return oz === 0.75 ? "¾ oz" : oz + " oz";
}

type MenuPour = Pick<PriceableFlightPour, "priceUsd" | "pourSizeOz">;

// Keep fractional cents until the entire flight has been priced.
function rawCents(pour: MenuPour, count: number) {
  const price = decimalToNumber(pour.priceUsd);
  const ounces = decimalToNumber(pour.pourSizeOz);
  if (price == null || price <= 0 || ounces == null || ounces <= 0)
    throw new Error("Every flight item needs a priced source pour");
  return (Math.round(price * 100) * flightSize(count)) / ounces;
}

export function calculateFlightLinePriceCents(
  pour: PriceableFlightPour,
): number {
  return Math.round(rawCents(pour, 1));
}

export function menuFlight(pours: MenuPour[], targetCount = pours.length) {
  if (pours.length > 4 || targetCount > 4 || targetCount < pours.length || !Number.isInteger(targetCount))
    throw new Error("Flights support up to four pours");
  const size = flightSize(targetCount);
  const raw = pours.map((p) => rawCents(p, targetCount));
  const cents = raw.map((n) => (size === 1 ? Math.round(n) : Math.floor(n)));
  if (size === 0.75) {
    // Allocate odd cents to the largest remainders so line amounts add to the bill.
    const total = Math.round(Number(raw.reduce((a, b) => a + b, 0).toFixed(8)));
    const extra = total - cents.reduce((a, b) => a + b, 0);
    raw
      .map((n, i) => ({ i, fraction: n - cents[i] }))
      .sort((a, b) => b.fraction - a.fraction)
      .slice(0, extra)
      .forEach(({ i }) => cents[i]++);
  }
  // Apply the tasting premium once to the base flight, then round UP to $0.50.
  // Integer cents keep exact half-dollar boundaries from rounding up again.
  const baseCents = cents.reduce((a, b) => a + b, 0);
  const totalCents = Math.ceil((baseCents * 115) / 5000) * 50;
  // Spread the final price proportionally across pours, keeping line sums exact.
  const amounts = cents.map((n) =>
    baseCents ? Math.floor((n * totalCents) / baseCents) : 0,
  );
  const extra = totalCents - amounts.reduce((a, b) => a + b, 0);
  cents
    .map((n, i) => ({ i, remainder: baseCents ? (n * totalCents) % baseCents : 0 }))
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, extra)
    .forEach(({ i }) => amounts[i]++);
  return {
    size,
    amounts: amounts.map((n) => n / 100),
    total: totalCents / 100,
  };
}

export function calculateFlightPricing(
  pours: PriceableFlightPour[],
): FlightPricingResult {
  const { amounts, total } = menuFlight(pours);
  return {
    formulaVersion: FLIGHT_PRICING_FORMULA_VERSION,
    totalPriceUsd: total,
    lines: pours.map((p, i) => ({
      venueSpiritId: p.venueSpiritId,
      spiritPourId: p.id,
      linePriceUsd: amounts[i],
    })),
  };
}

export function hasCurrentFlightPrice(flight: {
  pricingFormulaVersion: string | null; suggestedPriceUsd: unknown;
  items: { pourSizeOz: unknown; spiritPour: { priceUsd: unknown; pourSizeOz: unknown } | null }[];
}) {
  if (flight.pricingFormulaVersion !== FLIGHT_PRICING_FORMULA_VERSION || flight.items.length < 2 || flight.items.length > 4
    || flight.items.some(i => Number(i.pourSizeOz) !== FLIGHT_POUR_SIZE_OZ || !i.spiritPour)) return false;
  try {
    return Number(flight.suggestedPriceUsd) === menuFlight(flight.items.map(i => ({
      priceUsd: Number(i.spiritPour!.priceUsd), pourSizeOz: Number(i.spiritPour!.pourSizeOz),
    }))).total;
  } catch { return false; }
}
