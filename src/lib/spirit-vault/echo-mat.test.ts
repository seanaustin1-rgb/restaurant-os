import { describe, expect, it } from "vitest";
import { echoMat } from "./echo-mat";
const pour = {
  name: "Michter’s US*1 Rye",
  proof: "84.8 proof",
  style: "Rye",
  origin: null,
  itemNote: "<script>alert(1)</script>",
  taste: null,
  topNotes: ["Spice", "Pending"],
  bites: ["PRIVATE PREP"],
};
const make = (n: number) =>
  echoMat({ name: "<Test>", venueName: "Echo", pours: Array(n).fill(pour) });
describe("Echo print layout", () => {
  it("keeps the five glass legal format", () => {
    const html = make(5);
    expect(html.match(/class="ring"/g)).toHaveLength(5);
    expect(html).toContain("size:14in 8.5in");
    expect(html).toContain("width:2.25in;height:2.25in");
    expect(html).toContain('class="ring">V<');
  });
  it("escapes input and omits private pairing suggestions and placeholders", () => {
    const html = make(2);
    expect(html).toContain("&lt;Test&gt;");
    expect(html).toContain("Michter’s Rye");
    expect(html).not.toMatch(/PRIVATE PREP|Pending|<script>alert/);
  });
  it.each([1, 6])("rejects %i pours", (n) => expect(() => make(n)).toThrow());
  it("prints published tasting notes and metadata with a blank fallback", () => {
    const html = echoMat({ name: "Flight", venueName: "Echo", pours: [
      { ...pour, age: "6 years", origin: "Distillery · Virginia", tasting: { nose: "Honey & oak", palate: "Caramel", finish: "Long" } }, pour,
    ] });
    expect(html).toContain("Honey &amp; oak"); expect(html).toContain("6 years");
    expect(html).toContain("Distillery · Virginia"); expect(html).toContain('class="note-text lines"');
    expect(html).not.toMatch(/sources|PRIVATE PREP/);
  });
  it("keeps unverified age ranges out of compact metadata and aligns tasting rows", () => {
    const html = echoMat({ name: "Flight", venueName: "Echo", pours: Array(4).fill({ ...pour, age: "No age statement (typically 6-8 years)" }) });
    expect(html).toContain("Age not stated"); expect(html).not.toContain("typically 6-8 years");
    expect(html.match(/class="tasting-row"/g)).toHaveLength(12);
    expect(html).not.toContain("Add a pairing note");
  });
  it("prints the through-line, recognition and founding year only when given", () => {
    const html = echoMat({ name: "Flight", venueName: "Echo", throughLine: "One <rule>.", pours: [
      { ...pour, age: "4 yr (BiB)", recognition: { title: "World’s Best Bourbon", detail: "World Whiskies Awards, 2026" }, since: "Since 2014" }, pour,
    ] });
    expect(html).toContain("One &lt;rule&gt;."); expect(html).toContain("4 years");
    expect(html.match(/class="award-title"/g)).toHaveLength(1); expect(html.match(/class="since"/g)).toHaveLength(1);
    expect(make(2)).not.toMatch(/class="through"|class="award-title"|class="since"/);
  });
});
