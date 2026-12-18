import { curatedText } from "./transform";
import { tastingText } from "./tasting";
import type { QueueSnapshot } from "./flight-queue.server";
// Explicit allowlist: no price, ticket/access code, email, internal ID or account URL.
export function flightShareText(flight: QueueSnapshot, displayName?: string) {
  return [displayName ? `${displayName}'s tasting flight` : "My tasting flight", flight.venueName,
    ...flight.pours.map((pour, i) => [`${i + 1}. ${pour.name}`,
      ...Object.entries(tastingText(pour.tasting)).flatMap(([label, note]) => curatedText(note) ? [`${label}: ${curatedText(note)}`] : [])].join("\n"))].join("\n\n");
}
