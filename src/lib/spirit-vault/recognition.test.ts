import { describe, expect, it } from "vitest";
import { bestRecognition } from "./recognition";
const p = (title: string, date: string | null = "2024", verified = true) => ({ title, source: "Judge (Magazine)", date, verified });
describe("bestRecognition", () => {
  it("prefers a world's best title, then top medals, then scores", () => {
    expect(bestRecognition([p("93 Points"), p("Master Medal"), p("World's Best Bourbon")])?.title).toBe("World’s Best Bourbon");
    expect(bestRecognition([p("93 Points"), p("Master Medal")])?.title).toBe("Master Medal");
    expect(bestRecognition([p("89 Points"), p("93 Points")])).toEqual({ title: "93 Points", detail: "Judge, 2024" });
  });
  it("keeps the headline short and moves the rest to the credit line", () => {
    expect(bestRecognition([p("92 Points · #4 on Top 20 Whiskies of 2019", "2019")])).toEqual({ title: "92 Points", detail: "#4 on Top 20 Whiskies of 2019 · Judge" });
  });
  it("moves a batch in parentheses to the credit line and ignores malformed press", () => {
    expect(bestRecognition([p("94 Points (Batch 2025-02)", "2025")])).toEqual({ title: "94 Points", detail: "Batch 2025-02 · Judge, 2025" });
    expect(bestRecognition({ title: "93 Points" })).toBeNull();
    expect(bestRecognition([null, "x", p("93 Points")])?.title).toBe("93 Points");
  });
  it("leaves out bronze, low scores, undated and unverified entries", () => {
    expect(bestRecognition([p("Bronze Medal"), p("86 Points"), p("Silver Medal · 81 Points"), p("95 Points", null), p("Gold Medal", "2024", false), p("A-")])).toBeNull();
    expect(bestRecognition(undefined)).toBeNull();
  });
});
