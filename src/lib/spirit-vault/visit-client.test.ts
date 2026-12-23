import { afterEach, beforeEach, expect, it, vi } from "vitest";
beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it("flushes the latest draft before signup and retries a failed save", async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ ok: true }); vi.stubGlobal("fetch", fetcher);
  const { scheduleVisitDraft, flushVisitDraft } = await import("./visit-client");
  scheduleVisitDraft({ kind: "draft", slugs: ["rye"], count: 3 });
  scheduleVisitDraft({ kind: "draft", slugs: ["rye", "bourbon"], count: 3 });
  expect(await flushVisitDraft()).toBe(false); expect(await flushVisitDraft()).toBe(true);
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ kind: "draft", slugs: ["rye", "bourbon"], count: 3 });
  await flushVisitDraft(); expect(fetcher).toHaveBeenCalledTimes(2);
});
it("serializes updates so an older request cannot overwrite the latest draft", async () => {
  let finish!: (value: { ok: boolean }) => void;
  const fetcher = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue({ ok: true }); vi.stubGlobal("fetch", fetcher);
  const { scheduleVisitDraft, flushVisitDraft } = await import("./visit-client");
  scheduleVisitDraft({ kind: "draft", slugs: ["rye"], count: 3 }); const first = flushVisitDraft(); await Promise.resolve();
  scheduleVisitDraft({ kind: "draft", slugs: ["rye", "bourbon"], count: 3 }); const second = flushVisitDraft();
  expect(fetcher).toHaveBeenCalledTimes(1); finish({ ok: true }); await first; await second;
  expect(JSON.parse(fetcher.mock.calls[1][1].body).slugs).toEqual(["rye", "bourbon"]);
});
