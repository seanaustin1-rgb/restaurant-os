import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { loadGuestRecords } from "./load-guest-records";

// Exercise the guest page's own autoPaths() (no fork): extract it and CAT_GROUPS
// from the HTML and run it over every guest-visible bottle.
const html = readFileSync(join(process.cwd(), "docs/spirit-vault/spirit-vault-prototype.html"), "utf8");

function extractFunction(src: string, name: string): string {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`${name} not found`);
  let depth = 0;
  for (let j = src.indexOf("{", start); j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}" && --depth === 0) return src.slice(start, j + 1);
  }
  throw new Error(`unbalanced ${name}`);
}

const groupsSrc = html.match(/const CAT_GROUPS = (\{[\s\S]*?\n\});/)?.[1];
// eslint-disable-next-line no-new-func -- first-party repo source, test only
const autoPaths = new Function(`${extractFunction(html, "autoPaths")}; return autoPaths;`)() as (
  b: any,
  pool: any[],
  groups: Record<string, string[] | null>,
) => Record<"lighter" | "similar" | "adventurous", { ref: string; name: string; d: string; why: string }[]>;
// eslint-disable-next-line no-new-func -- first-party repo source, test only
const pathsFor = new Function(
  `${extractFunction(html, "autoPaths")}; ${extractFunction(html, "pathsFor")}; return pathsFor;`,
)() as (b: any, pool: any[], groups: Record<string, string[] | null>) => Record<string, { ref: string }[]>;
// eslint-disable-next-line no-new-func
const CAT_GROUPS = new Function(`return ${groupsSrc};`)();

const pool = loadGuestRecords().filter(
  (r: any) => (r.recordStatus ?? "published") === "published" && (r.publicationStatus ?? "published") === "published",
);

describe("automatic compare & continue suggestions", () => {
  it("found the engine and the tab groups", () => {
    expect(typeof autoPaths).toBe("function");
    expect(Object.keys(CAT_GROUPS)).toContain("Bourbon");
    expect(pool.length).toBeGreaterThan(250);
  });

  it("only suggests other guest-visible bottles, never twice, with factual lines", () => {
    const ids = new Set(pool.map((b: any) => b.id));
    for (const b of pool) {
      const p = autoPaths(b, pool, CAT_GROUPS);
      const all = [...p.lighter, ...p.similar, ...p.adventurous];
      const refs = all.map((r) => r.ref);
      expect(new Set(refs).size).toBe(refs.length);
      for (const r of all) {
        expect(ids.has(r.ref)).toBe(true);
        expect(r.ref).not.toBe(b.id);
        expect(`${r.d} ${r.why}`).not.toMatch(/undefined|NaN|null/);
      }
      for (const r of p.lighter) {
        const x: any = pool.find((y: any) => y.id === r.ref);
        expect(x.proofN).toBeLessThanOrEqual(b.proofN - 5);
      }
    }
  });

  it("gives nearly every guest bottle at least one suggestion", () => {
    const empty = pool.filter((b: any) => {
      const p = autoPaths(b, pool, CAT_GROUPS);
      return p.lighter.length + p.similar.length + p.adventurous.length === 0;
    });
    expect(empty.map((b: any) => b.id)).toEqual([]);
  });

  it("never shows the same bottle twice once hand-picked and automatic rows are combined", () => {
    for (const b of pool) {
      const p = pathsFor(b, pool, CAT_GROUPS);
      const refs = [...p.lighter, ...p.similar, ...p.adventurous].map((r) => r.ref);
      expect(new Set(refs).size, b.id).toBe(refs.length);
      expect(refs).not.toContain(b.id);
    }
  });

  it("drops a hand-picked bottle repeated across sections", () => {
    const [a, x] = pool;
    const b = { ...a, paths: { lighter: [{ ref: x.id }], similar: [{ ref: x.id }], adventurous: [] } };
    const p = pathsFor(b, pool, CAT_GROUPS);
    const refs = [...p.lighter, ...p.similar, ...p.adventurous].map((r) => r.ref);
    expect(refs.filter((r) => r === x.id)).toHaveLength(1);
  });
});
