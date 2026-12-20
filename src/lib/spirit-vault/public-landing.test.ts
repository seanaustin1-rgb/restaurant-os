import { describe, expect, it } from "vitest";
import { PUBLIC_VAULT_URL, publicLandingHtml } from "./public-landing";

describe("public Vault landing", () => {
  const html = publicLandingHtml();

  it("shows all three experiences as teasers", () => {
    for (const t of ["Explore the shelf", "Get help choosing", "Build a flight"]) expect(html).toContain(t);
  });

  it("leads with scanning the table QR; manual code is a secondary fallback", () => {
    expect(html.indexOf("QR code on today’s table card")).toBeLessThan(html.indexOf("Can’t scan?"));
    expect(html).toMatch(/<details class="code">/);
  });

  it("shares only the clean public URL and contains no unlock link or price", () => {
    expect(html).toContain(`<link rel="canonical" href="${PUBLIC_VAULT_URL}"/>`);
    expect(html).not.toContain("location.href,");
    expect(html).not.toMatch(/\/v\/[0-9A-Z]{4,}/);
    expect(html).not.toMatch(/[?&]k=/);
    expect(html).not.toMatch(/\$\d/);
  });

  it("explains expired codes and visits", () => {
    expect(publicLandingHtml({ notice: "expired" })).toContain("That code has expired");
    expect(publicLandingHtml({ notice: "visit-expired" })).toContain("four-hour visit has ended");
  });
});
