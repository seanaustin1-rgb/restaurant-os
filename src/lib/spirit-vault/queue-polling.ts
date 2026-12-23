// Shared by the bartender queue and the waiting-flight notice. No overlapping
// reads, no cached responses, and a bounded wait before reporting disconnection.
export function startQueuePolling<T>(url: string, onData: (value: T) => void, onError: () => void) {
  let stopped = false;
  let active: AbortController | null = null;
  const refresh = async () => {
    if (stopped || active) return;
    const controller = new AbortController();
    active = controller;
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, { cache: "no-store", credentials: "same-origin", signal: controller.signal });
      if (!response.ok) throw new Error("Queue unavailable");
      const value: T = await response.json();
      if (!stopped) onData(value);
    } catch { if (!stopped) onError(); }
    finally { clearTimeout(timeout); active = null; }
  };
  const resume = () => { void refresh(); };
  const interval = setInterval(resume, 2000);
  window.addEventListener("focus", resume);
  window.addEventListener("online", resume);
  window.addEventListener("pageshow", resume);
  document.addEventListener("visibilitychange", resume);
  resume();
  return { refresh, stop() {
    stopped = true; active?.abort(); clearInterval(interval);
    window.removeEventListener("focus", resume);
    window.removeEventListener("online", resume);
    window.removeEventListener("pageshow", resume);
    document.removeEventListener("visibilitychange", resume);
  } };
}
