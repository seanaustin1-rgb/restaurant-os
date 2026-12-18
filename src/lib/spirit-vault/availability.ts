const UNAVAILABLE_AVAILABILITY_PATTERNS = [
  /\bout\s+of\s+stock\b/,
  /\bsold\s+out\b/,
  /\bunavailable\b/,
  /\bnot\s+available\b/,
  /\binactive\b/,
  /\bdiscontinued\b/,
  /\bdisabled\b/,
  /\bhidden\b/,
  /\b86(?:'d|ed)?\b/,
];

export function isFlightPourUnavailable(
  availability: string | null | undefined,
): boolean {
  const value = availability?.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!value) return false;
  return UNAVAILABLE_AVAILABILITY_PATTERNS.some((pattern) =>
    pattern.test(value),
  );
}

export function pourIsAvailable(
  availability: string | null | undefined,
): boolean {
  return !isFlightPourUnavailable(availability);
}

type SourcePour = {
  priceUsd: unknown;
  pourSizeOz: unknown;
  availability?: string | null;
};
export function usablePour(p: SourcePour) {
  return (
    [p.priceUsd, p.pourSizeOz].every(
      (n) => Number.isFinite(Number(n)) && Number(n) > 0,
    ) && pourIsAvailable(p.availability)
  );
}
export const itemEligibility = {
  venueSpiritId: true,
  venueSpirit: { select: { recordStatus: true, publicationStatus: true } },
  spiritPour: {
    select: {
      venueSpiritId: true,
      priceUsd: true,
      pourSizeOz: true,
      availability: true,
    },
  },
} as const;
type FlightItem = {
  venueSpiritId: string;
  venueSpirit: { recordStatus: string; publicationStatus: string };
  spiritPour: (SourcePour & { venueSpiritId: string }) | null;
};
export function flightAvailable(items: FlightItem[]) {
  return (
    items.length >= 2 &&
    items.length <= 4 &&
    new Set(items.map((i) => i.venueSpiritId)).size === items.length &&
    items.every(
      ({ venueSpiritId, venueSpirit, spiritPour }) =>
        venueSpirit.recordStatus === "PUBLISHED" &&
        venueSpirit.publicationStatus === "PUBLISHED" &&
        spiritPour != null &&
        spiritPour.venueSpiritId === venueSpiritId &&
        usablePour(spiritPour),
    )
  );
}
