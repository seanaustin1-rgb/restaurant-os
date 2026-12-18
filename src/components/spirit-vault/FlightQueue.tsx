"use client";
import { useEffect, useRef, useState } from "react";
import { startQueuePolling } from "@/lib/spirit-vault/queue-polling";
import type { loadFlightQueue } from "@/lib/spirit-vault/flight-queue.server";
import { FlightRequestCard } from "./FlightRequestCard";
import { FlightHistory } from "./FlightHistory";
import { closeFlightRequest } from "@/app/admin/spirit-vault/queue/actions";
type QueueData = Awaited<ReturnType<typeof loadFlightQueue>>;

export function FlightQueue({ restaurantId, initial }: { restaurantId: string; initial: QueueData | null }) {
  const [queue, setQueue] = useState(initial);
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const [view, setView] = useState<"today" | "history">("today");
  const [pending, setPending] = useState(false);
  const acting = useRef(false);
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
  const close = async (id: string, status: "PRINTED" | "CANCELLED") => {
    if (acting.current) return;
    acting.current = true; setPending(true); setError("");
    try {
      const result = await closeFlightRequest(restaurantId, id, status);
      if (result.error) setError(result.error);
      else await poller.current?.refresh();
    } catch { setError("Could not update this request. Please try again."); }
    finally { acting.current = false; setPending(false); }
  };
  return <section className="space-y-4" aria-label="Bartender flight queue">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p className={connected ? "text-health-green" : "text-muted"} role="status">{connected ? "● Live · updates automatically" : "Connecting to flight queue…"}{checkedAt && <span className="block text-xs text-muted">Last checked {checkedAt}</span>}</p>
      <button className="min-h-[44px] rounded border border-line px-3 py-2" onClick={() => void poller.current?.refresh()}>Check now</button>
    </div>
    {error && <p role="alert" className="rounded border border-copper-dim p-3">{error}</p>}
    {connectionError && <p role="alert" className="rounded border border-copper-dim p-3">{connectionError}</p>}
    {!queue && <p role="status">Checking flight queue…</p>}
    {queue && <p aria-live="polite">{queue.pending} {queue.pending === 1 ? "flight" : "flights"} waiting to print</p>}
    <div className="flex gap-3" role="group" aria-label="Queue view">
      <button className="rounded border border-line px-4 py-3" aria-pressed={view === "today"} onClick={() => setView("today")}>Today</button>
      <button className="rounded border border-line px-4 py-3" aria-pressed={view === "history"} onClick={() => setView("history")}>History</button>
    </div>
    {view === "today" ? <>
      <h2 className="font-display text-xl">Waiting to print</h2>
      {queue?.entries.map(entry => <FlightRequestCard key={entry.id} entry={entry} restaurantId={restaurantId} busy={pending}
        confirmPrinted={() => void close(entry.id, "PRINTED")} cancel={() => void close(entry.id, "CANCELLED")} />)}
      {queue && !queue.entries.length && <p className="text-sm text-muted">No flights waiting. Unfinished requests carry over automatically.</p>}
      <h2 className="font-display text-xl">Completed today</h2>
      {queue?.completed.map(entry => <FlightRequestCard key={entry.id} entry={entry} restaurantId={restaurantId} />)}
      {queue && !queue.completed.length && <p className="text-sm text-muted">Printed and cancelled flights will appear here, then remain available in History.</p>}
    </> : <FlightHistory restaurantId={restaurantId} />}
  </section>;
}
