import { describe, expect, it } from "vitest";
import { loadGuestRecords } from "./load-guest-records";
import { makerSince } from "./maker-since";
describe("makerSince", () => {
  it("names the brand when the year isn't the printed maker's own", () => {
    expect(makerSince("new-riff-bib", "New Riff Distilling")).toBe("Since 2014");
    expect(makerSince("heaven-hill-bottled-in-bond", "Bernheim Distillery")).toBe("Heaven Hill, since 1935");
    expect(makerSince("jameson-original", "Midleton Distillery")).toBe("Jameson, since 1780");
    expect(makerSince("makers-mark-46", "Maker’s Mark Distillery")).toBe("Since 1953");
  });
  it("stays blank when the year isn't settled or the maker is unknown", () => {
    expect(makerSince("buffalo-trace-kentucky-straight-bourbon", "Buffalo Trace Distillery")).toBeNull();
    expect(makerSince("green-spot-single-pot-still", "Midleton Distillery")).toBeNull();
    expect(makerSince("x", null)).toBeNull();
    expect(makerSince("x", "constructor")).toBeNull();
  });
  it("covers most of the Vault", () => {
    const records = loadGuestRecords() as { id: string; dist?: { name?: string } }[];
    expect(records.filter((r) => makerSince(r.id, r.dist?.name)).length).toBeGreaterThan(170);
  });
});
