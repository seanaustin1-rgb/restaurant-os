"use client";
type Draft = { kind: "draft"; slugs: string[]; count: number };
let latest: Draft | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let chain = Promise.resolve(true);
let saved = "";
export function scheduleVisitDraft(draft: Draft) {
  latest = draft; clearTimeout(timer);
  timer = setTimeout(() => { void flushVisitDraft(); }, 500);
}
export function flushVisitDraft(): Promise<boolean> {
  clearTimeout(timer);
  if (!latest) return chain;
  const body = JSON.stringify(latest);
  chain = chain.then(async () => {
    if (body === saved) return true;
    try {
      const response = await fetch("/vault/visit/activity", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
      if (response.ok) saved = body;
      return response.ok;
    } catch { return false; }
  });
  return chain;
}
