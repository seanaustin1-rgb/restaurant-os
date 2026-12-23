import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startQueuePolling } from "./queue-polling";
beforeEach(() => {
  vi.useFakeTimers(); vi.stubGlobal("window", new EventTarget()); vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: true }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it("updates a waiting queue without navigation, including while the tab is in the background", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ pending: 0 })).mockResolvedValue(Response.json({ pending: 1 }));
  vi.stubGlobal("fetch", fetcher); const data = vi.fn(); const failure = vi.fn();
  const reader = startQueuePolling("/queue", data, failure);
  await vi.advanceTimersByTimeAsync(0); expect(data).toHaveBeenLastCalledWith({ pending: 0 });
  await vi.advanceTimersByTimeAsync(2000); expect(data).toHaveBeenLastCalledWith({ pending: 1 });
  expect(fetcher.mock.calls[1][1]).toMatchObject({ cache: "no-store", credentials: "same-origin" });
  expect(failure).not.toHaveBeenCalled(); reader.stop();
});
it("reconnects immediately on return and removes listeners on unmount", async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ pending: 1 })); vi.stubGlobal("fetch", fetcher);
  const reader = startQueuePolling("/queue", vi.fn(), vi.fn()); await vi.advanceTimersByTimeAsync(0);
  window.dispatchEvent(new Event("focus")); await vi.advanceTimersByTimeAsync(0);
  expect(fetcher).toHaveBeenCalledTimes(2);
  reader.stop(); window.dispatchEvent(new Event("online")); await vi.advanceTimersByTimeAsync(5000);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("bounds hung reads, reports loss of connection and recovers without overlapping requests", async () => {
  const fetcher = vi.fn().mockImplementationOnce((_url, options: RequestInit) => new Promise((_resolve, reject) => {
    options.signal?.addEventListener("abort", () => reject(new Error("timeout")));
  })).mockImplementation(async () => Response.json({ pending: 2 }));
  vi.stubGlobal("fetch", fetcher); const data = vi.fn(); const failure = vi.fn();
  const reader = startQueuePolling("/queue", data, failure);
  await vi.advanceTimersByTimeAsync(4000); expect(fetcher).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1000); expect(failure).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1000); expect(data).toHaveBeenCalledWith({ pending: 2 }); reader.stop();
});
