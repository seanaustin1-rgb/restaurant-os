import { describe, expect, it, vi } from "vitest";
import { sendTraining } from "./send";
describe("training form submission", () => {
  it("passes results through and turns a dropped or silent connection into a retryable message", async () => {
    expect(await sendTraining<{ id?: string; error?: string }>(async () => ({ id: "lesson" }))).toEqual({ id: "lesson" });
    expect((await sendTraining<{ error?: string }>(async () => { throw new TypeError("Failed to fetch"); })).error).toMatch(/still on this page/);
    vi.useFakeTimers();
    const silent = sendTraining<{ error?: string }>(() => new Promise(() => {}), 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await silent).error).toMatch(/still on this page/);
    vi.useRealTimers();
  });
});
