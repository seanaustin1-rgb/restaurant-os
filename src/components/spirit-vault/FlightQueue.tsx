"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { startQueuePolling } from "@/lib/spirit-vault/queue-polling";
import type { loadFlightQueue } from "@/lib/spirit-vault/flight-queue.server";
import { closeFlightRequest } from "@/app/admin/spirit-vault/queue/actions";
type QueueData = Awaited<ReturnType<typeof loadFlightQueue>>;

export function FlightQueue({ restaurantId, initial }: { restaurantId: string; initial: QueueData | null }) {
  const [queue, setQueue] = useState(initial);
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const [opened, setOpened] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const [connected, setConnected] = useState(false);
  const [checkedAt, setCheckedAt] = useState("");
  const poller = useRef<ReturnType<typeof startQueuePolling<QueueData>> | null>(null);
  useEffect(() => {
    const reader = startQueuePolling<QueueData>(`/admin/spirit-vault/queue/status?restaurantId=${encodeURIComponent(restaurantId)}`, data => {
      setQueue(data); setConnectionError(""); setConnected(true);
      setCheckedAt(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }));
    }, () => { setConnected(false); setConnectionError("Connection lost. The flight list may be out of date. Reconnecting…"); });
    poller.current = reader;
    return () => { reader.stop(); poller.current = null; };
  }, [restaurantId]);
  const close = (id: string, status: "PRINTED" | "CANCELLED") => startTransition(async () => {
    setError("");
    const result = await closeFlightRequest(restaurantId, id, status);
    if (result.error) setError(result.error);
    else await poller.current?.refresh();
  });
  return <section className="space-y-4" aria-label="Bartender flight queue">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p className={connected ? "text-health-green" : "text-muted"} role="status">{connected ? "● Live · updates automatically" : "Connecting to flight queue…"}{checkedAt && <span className="block text-xs text-muted">Last checked {checkedAt}</span>}</p>
      <button className="min-h-[44px] rounded border border-line px-3 py-2" onClick={() => void poller.current?.refresh()}>Check now</button>
    </div>
    {error && <p role="alert" className="rounded border border-copper-dim p-3">{error}</p>}
    {connectionError && <p role="alert" className="rounded border border-copper-dim p-3">{connectionError}</p>}
    {!queue && <p role="status">Checking flight queue…</p>}
    {queue && <p aria-live="polite">{queue.pending} {queue.pending === 1 ? "flight" : "flights"} waiting to print</p>}
    {queue?.entries.map(entry => <article key={entry.id} className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-mono text-xl text-copper-soft">{entry.reference}</h2><span>${entry.total.toFixed(2)} · ¾ oz each</span></div>
      <p className="text-xs text-muted">Received <time dateTime={entry.createdAt}>{entry.receivedAtLabel}</time></p>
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
