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
      {waiting && confirmPrinted && !opened && <button className="rounded border border-line px-4 py-3 disabled:opacity-40" disabled={busy}
        onClick={() => { if (window.confirm(`Did the placemat for flight ${entry.reference} print?`)) confirmPrinted(); }}>Already printed</button>}
      {waiting && cancel && <button className="rounded border border-line px-4 py-3 disabled:opacity-40" disabled={busy} onClick={() => { if (window.confirm(`Cancel flight ${entry.reference}?`)) cancel(); }}>Cancel request</button>}
    </div>
    {waiting && opened && confirmPrinted && <PrintCheck reference={entry.reference} busy={busy} yes={confirmPrinted} no={() => setOpened(false)} />}
    {printed && <p className="text-xs">Reprints preserve the original flight. To order it again, submit a new request.</p>}
  </article>;
}

/** Shown once the placemat has been opened: the browser can't tell whether paper came out. */
export function PrintCheck({ reference, busy, yes, no }: { reference: string; busy: boolean; yes: () => void; no: () => void }) {
  return <div role="group" aria-label={`Did flight ${reference} print?`} className="space-y-3 rounded-xl border-2 border-copper-soft p-4">
    <p className="font-display text-2xl">Did it print?</p>
    <button className="min-h-[56px] w-full rounded-lg bg-copper-soft px-4 py-3 text-lg font-semibold text-ink disabled:opacity-40" disabled={busy} onClick={yes}>{busy ? "Saving…" : "Yes, it printed"}</button>
    <button className="min-h-[44px] w-full rounded-lg border border-line px-4 py-2 disabled:opacity-40" disabled={busy} onClick={no}>Not yet</button>
  </div>;
}
