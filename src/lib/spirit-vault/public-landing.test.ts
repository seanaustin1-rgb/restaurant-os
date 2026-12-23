import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_VAULT_URL, publicLandingHtml, shelfGroups } from "./public-landing";

describe("public Vault landing", () => {
  const html = publicLandingHtml();

  it("shows all three experiences as teasers", () => {
    for (const t of ["Browse the shelf", "Find your next pour", "Build a tasting flight"]) expect(html).toContain(t);
  });

  it("leads with scanning the table QR; manual code is a secondary fallback", () => {
    expect(html.indexOf("code on today’s table card")).toBeLessThan(html.indexOf("Can’t scan it?"));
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

  it("groups shelf names, escapes them, and never shows prices", () => {
    const groups = shelfGroups([{ category: "Rye", name: "A <b>" }, { category: "Bourbon", name: "B" }, { category: "Bourbon", name: "B" }]);
    expect(groups.map(g => g.category)).toEqual(["Bourbon", "Rye"]);
    expect(groups[0].names).toEqual(["B"]);
    const page = publicLandingHtml({ shelf: groups });
    expect(page).toContain("A &lt;b&gt;");
    expect(page).toContain("2 bottles");
    expect(page.indexOf("Build a tasting flight")).toBeLessThan(page.indexOf("Our cellar"));
  });

  it("drops placeholder names and categories", () => {
    const groups = shelfGroups([
      { category: "Bourbon", name: "Pending source confirmation" },
      { category: "Pending", name: "Real Bottle" },
      { category: "Rye", name: "Real Rye" },
    ]);
    expect(groups).toEqual([{ category: "Rye", names: ["Real Rye"] }]);
  });
});

it("offers flavor discovery and links the mobile scan bar to the instructions", () => {
  const html = publicLandingHtml();
  expect(html).toContain("Pick up to three flavors");
  expect(html).toContain('class="scan-bar" href="#scan-instructions"');
  expect(html).toContain('id="scan-instructions"');
  expect(html).toContain(".scan-bar{display:none}");
  expect(html).toContain("@media(max-width:767px)");
  expect(html).toContain("env(safe-area-inset-bottom)");
});

it("uses local artwork only and puts a solid contrast layer behind hero copy", () => {
  const html = publicLandingHtml({ artwork: true });
  expect(html).toContain('src="/spirit-vault/echo-reserve-artwork.webp"');
  expect(html).toContain("rgba(14,13,12,.66)");
  expect(publicLandingHtml()).not.toContain('class="artwork"');
});

it("ships the painting the public page points to", () => {
  // Vercel functions can't see public/, so the page never checks for it at run time.
  expect(existsSync(join(process.cwd(), "public", "spirit-vault", "echo-reserve-artwork.webp"))).toBe(true);
  expect(readFileSync(join(process.cwd(), "src", "app", "vault", "route.ts"), "utf8")).toContain("artwork: true");
});
