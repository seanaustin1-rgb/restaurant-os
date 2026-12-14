"use client";
import { useEffect, useState, useTransition } from "react";
import type { loadFlightQueue } from "@/lib/spirit-vault/flight-queue.server";
import { closeFlightRequest } from "@/app/admin/spirit-vault/queue/actions";
type QueueData = Awaited<ReturnType<typeof loadFlightQueue>>;

export function FlightQueue({ restaurantId, initial }: { restaurantId: string; initial: QueueData | null }) {
  const [queue, setQueue] = useState(initial);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const refresh = async (signal?: AbortSignal) => {
    const response = await fetch(`/admin/spirit-vault/queue/status?restaurantId=${encodeURIComponent(restaurantId)}`, { cache: "no-store", signal });
    if (!response.ok) throw Error("Queue unavailable. Refresh before relying on this list.");
    const data: QueueData = await response.json();
    if (!signal?.aborted) { setQueue(data); setError(""); }
  };
  useEffect(() => {
    const controller = new AbortController();
    const poll = () => { if (!document.hidden) refresh(controller.signal).catch(() => { if (!controller.signal.aborted) setError("Queue unavailable. Refresh before relying on this list."); }); };
    poll(); const interval = setInterval(poll, 10000);
    window.addEventListener("focus", poll); document.addEventListener("visibilitychange", poll);
    return () => { controller.abort(); clearInterval(interval); window.removeEventListener("focus", poll); document.removeEventListener("visibilitychange", poll); };
  }, [restaurantId]);
  const close = (id: string, status: "PRINTED" | "CANCELLED") => startTransition(async () => {
    const result = await closeFlightRequest(restaurantId, id, status);
    if (result.error) setError(result.error);
    else try { await refresh(); } catch { setError("Refresh the queue to see the latest status."); }
  });
  return <section className="space-y-4" aria-label="Bartender flight queue">
    {error && <p role="alert" className="rounded border border-copper-dim p-3">{error}</p>}
    {!queue && <p role="status">Checking flight queue…</p>}
    {queue && <p aria-live="polite">{queue.pending} flights waiting to print</p>}
    {queue?.entries.map(entry => <article key={entry.id} className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-mono text-xl text-copper-soft">{entry.reference}</h2><span>${entry.total.toFixed(2)} · ¾ oz each</span></div>
      <p className="text-xs text-muted">Received {new Date(entry.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
      <ol className="list-inside list-decimal">{entry.pours.map((name, i) => <li key={i}>{name}</li>)}</ol>
      <div className="flex flex-wrap gap-3">
        <a target="_blank" rel="noopener" className="rounded bg-copper-soft px-4 py-3 font-semibold text-ink"
          href={`/admin/spirit-vault/queue/print?restaurantId=${encodeURIComponent(restaurantId)}&id=${encodeURIComponent(entry.id)}`}
          onClick={() => setOpened([...opened, entry.id])}>Open &amp; print placemat ↗</a>
        <button className="rounded border border-line px-4 py-3 disabled:opacity-40" disabled={pending || !opened.includes(entry.id)} onClick={() => close(entry.id, "PRINTED")}>Confirm printed</button>
        <button className="rounded border border-line px-4 py-3 disabled:opacity-40" disabled={pending} onClick={() => { if (window.confirm(`Cancel flight ${entry.reference}?`)) close(entry.id, "CANCELLED"); }}>Cancel request</button>
      </div>
    </article>)}
  </section>;
}
