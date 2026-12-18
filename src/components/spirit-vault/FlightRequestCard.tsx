"use client";
import { useState } from "react";
import type { loadFlightQueue } from "@/lib/spirit-vault/flight-queue.server";
type Entry = Awaited<ReturnType<typeof loadFlightQueue>>["entries"][number];
export function FlightRequestCard({ entry, restaurantId, busy = false, confirmPrinted, cancel }: {
  entry: Entry; restaurantId: string; busy?: boolean; confirmPrinted?: () => void; cancel?: () => void;
}) {
  const [opened, setOpened] = useState(false);
  const waiting = entry.status === "PENDING";
  const printed = entry.status === "PRINTED";
  return <article className={`space-y-3 rounded-xl border p-4 ${waiting ? "border-copper-dim bg-surface" : "border-line bg-line/30 text-muted"}`}>
    <div className="flex flex-wrap justify-between gap-2"><h3 className="font-mono text-xl">{entry.reference}</h3><span>${entry.total.toFixed(2)} · ¾ oz each</span></div>
    <p className="text-sm font-semibold">{waiting ? "Waiting to print" : printed ? "✓ Printed" : "Cancelled"}{entry.handledAtLabel && ` · ${entry.handledAtLabel}`}</p>
    {entry.guestName && <p className="text-sm">{entry.guestName}'s tasting flight</p>}
    <p className="text-xs text-muted">Received <time dateTime={entry.createdAt}>{entry.receivedDate} · {entry.receivedAtLabel}</time>{entry.carriedOver && " · Carried over from an earlier day"}</p>
    <ol className="list-inside list-decimal">{entry.pours.map((name, i) => <li key={i}>{name}</li>)}</ol>
    <div className="flex flex-wrap gap-3">
      {(waiting || printed) && <a target="_blank" rel="noopener" className={`rounded px-4 py-3 font-semibold ${waiting ? "bg-copper-soft text-ink" : "border border-line text-copper-soft"}`}
        href={`/admin/spirit-vault/queue/print?restaurantId=${encodeURIComponent(restaurantId)}&id=${encodeURIComponent(entry.id)}`}
        onClick={() => setOpened(true)}>{printed ? "Reprint placemat ↗" : "Open & print placemat ↗"}</a>}
      {waiting && confirmPrinted && <button className="rounded border border-line px-4 py-3 disabled:opacity-40" disabled={busy || !opened} onClick={confirmPrinted}>Confirm printed</button>}
      {waiting && cancel && <button className="rounded border border-line px-4 py-3 disabled:opacity-40" disabled={busy} onClick={() => { if (window.confirm(`Cancel flight ${entry.reference}?`)) cancel(); }}>Cancel request</button>}
    </div>
    {printed && <p className="text-xs">Reprints preserve the original flight. To order it again, submit a new request.</p>}
  </article>;
}
