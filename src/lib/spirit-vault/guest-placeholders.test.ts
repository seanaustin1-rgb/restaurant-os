import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { loadGuestRecords } from "./load-guest-records";

// Guests must never see internal draft placeholders ("Pending", "…pending Sean
// review", "Timeline pending source review") in the story/spec fields the page
// renders. Missing facts stay empty and the page leaves them out. 175 published
// bottles showed placeholder Distillery Story text until 2026-12-12.
const PLACEHOLDER =
  /^pending\b|pending (sean|source|producer) (review|confirmation|detail)|venue-ready story copy|timeline pending/i;

type Rec = {
  id: string;
  publicationStatus?: string;
  proof?: string;
  dist?: { coord?: string; history?: string; timeline?: [string, string][] };
};

describe("guest Vault never renders draft placeholders", () => {
  const published = (loadGuestRecords() as unknown as Rec[]).filter(
    (r) => r.publicationStatus === "published",
  );

  it("distillery story fields are real copy or empty", () => {
    const bad = published.flatMap((r) => {
      const hits: string[] = [];
      if (PLACEHOLDER.test(r.dist?.coord ?? "")) hits.push("coord");
      if (PLACEHOLDER.test(r.dist?.history ?? "")) hits.push("history");
      if ((r.dist?.timeline ?? []).some((t) => PLACEHOLDER.test(t[1] ?? ""))) hits.push("timeline");
      return hits.map((h) => `${r.id}:${h}`);
    });
    expect(bad).toEqual([]);
  });

  it("hero proof never reads 'Pending'", () => {
    expect(published.filter((r) => PLACEHOLDER.test(r.proof ?? "")).map((r) => r.id)).toEqual([]);
  });
});

// Database-backed records (src/lib/spirit-vault/vault-payload.ts) bypass
// makeBatchSpirit and can still carry "Pending" proof/place, so the page itself
// must screen those render sites through guestText().
describe("guest Vault render sites screen placeholder values", () => {
  const html = readFileSync(
    join(process.cwd(), "docs", "spirit-vault", "spirit-vault-prototype.html"),
    "utf8",
  );
  const m = html.match(/function guestText\(v\)\{[\s\S]*?\n\}/);
  const guestText = new Function(`${m![0]}; return guestText;`)() as (v: unknown) => boolean;

  it("guestText rejects placeholders and keeps real copy", () => {
    for (const p of ["Pending", "Pending source confirmation", "Timeline pending source review", "", null]) {
      expect(guestText(p)).toBe(false);
    }
    for (const ok of ["86", "Cask", "Louisville · Kentucky · USA"]) {
      expect(guestText(ok)).toBe(true);
    }
  });

  it("hero proof, card proof and distillery place go through guestText", () => {
    expect(html).toContain("guestText(b.proof) ? esc(b.proof) : '—'");
    expect(html).toContain("guestText(b.proof) && b.proof !== '—'");
    expect(html).toContain("guestText(b.dist.place) ? esc(b.dist.place) : ''");
  });
});
