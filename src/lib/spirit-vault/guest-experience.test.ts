import { Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { chooseKey, POUR_AXES, rankPours, toggleFlavor, type GuideBottle } from "./guest-experience";
import { guestExperienceHtml } from "./guest-experience-html";

function bottle(name: string, sweet: number, oak: number, patch: Partial<GuideBottle> = {}): GuideBottle {
  return { slug: name.toLowerCase(), name, category: "Rye", recordStatus: "PUBLISHED",
    publicationStatus: "PUBLISHED", available: true, flavor: { Sweet: sweet, Oak: oak }, ...patch };
}

describe("Find your pour", () => {
  it("ranks by the sum of chosen scores, breaks ties by name and returns three", () => {
    const items = [bottle("Zulu", 4, 5), bottle("Alpha", 2, 7), bottle("First", 5, 5), bottle("Last", 1, 0)];
    expect(rankPours(items, ["Sweet", "Oak"], POUR_AXES).map(x => x.name)).toEqual(["First", "Alpha", "Zulu"]);
    expect(rankPours(items, [], POUR_AXES)).toEqual([]);
  });

  it("never recommends unpublished or unavailable bottles", () => {
    const items = [bottle("Draft", 10, 10, { recordStatus: "DRAFT" }),
      bottle("Unpublished", 10, 10, { publicationStatus: "DRAFT" }),
      bottle("Out", 10, 10, { available: false }), bottle("Live", 1, 1)];
    expect(rankPours(items, ["Sweet", "Oak"], POUR_AXES).map(x => x.name)).toEqual(["Live"]);
  });

  it("allows three distinct picks and requires a deselection before a fourth", () => {
    const picks = ["Sweet", "Oak", "Spice"];
    expect(toggleFlavor(picks, "Fruit", POUR_AXES)).toBe(picks);
    expect(toggleFlavor(toggleFlavor(picks, "Oak", POUR_AXES), "Fruit", POUR_AXES))
      .toEqual(["Sweet", "Spice", "Fruit"]);
  });
});

it("chooses the feature, then a published allocated candidate, then any available shelf candidate", () => {
  const shelf = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
  expect(chooseKey(shelf, "a", ["b"], () => 0)).toBe(shelf[0]);
  expect(chooseKey(shelf, "missing", ["b", "missing"], () => 0)).toBe(shelf[1]);
  expect(chooseKey(shelf, null, [], () => .9)).toBe(shelf[2]);
  expect(chooseKey([], null, [], () => 0)).toBeUndefined();
});

it("emits a syntactically valid guest script without raw catalog HTML", () => {
  const html = guestExperienceHtml([bottle("</script>", 5, 3)], [{ slug: "key", name: "</script>" }], "key", "venue:day");
  expect(html.match(/<\/script>/g)).toHaveLength(1);
  expect(html).toContain("\\u003c/script");
  expect(() => new Script(html.match(/<script>([\s\S]+)<\/script>/)![1])).not.toThrow();
  expect(html).toContain("prefers-reduced-motion");
  expect(html).toContain("sessionStorage");
});
