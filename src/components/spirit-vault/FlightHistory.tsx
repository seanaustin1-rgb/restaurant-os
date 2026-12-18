"use client";
import { useEffect, useState } from "react";
import type { loadFlightHistory } from "@/lib/spirit-vault/flight-queue.server";
import { FlightRequestCard } from "./FlightRequestCard";
type History = Awaited<ReturnType<typeof loadFlightHistory>>;
export function FlightHistory({ restaurantId }: { restaurantId: string }) {
  const [code, setCode] = useState(""); const [date, setDate] = useState(""); const [page, setPage] = useState(0);
  const [result, setResult] = useState<History | null>(null); const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    const query = new URLSearchParams({ restaurantId, view: "history", code, date, page: String(page) });
    fetch(`/admin/spirit-vault/queue/status?${query}`, { cache: "no-store", signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error("Could not load flight history. Check the filters and try again.");
      const data: History = await response.json(); if (!controller.signal.aborted) setResult(data);
    }).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "History unavailable."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [restaurantId, code, date, page]);
  return <section className="space-y-4" aria-label="Flight history">
    <h2 className="font-display text-2xl">Flight history</h2>
    <p className="text-sm text-muted">Printed and cancelled requests from the last 12 months. Date filters use the venue's local day.</p>
    <div className="flex flex-wrap gap-3">
      <label className="text-sm">Flight code<input aria-label="Find flight code" maxLength={8} value={code}
        onChange={e => { setCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g, "")); setPage(0); }} className="mt-1 block rounded border border-line bg-ink p-3" /></label>
      <label className="text-sm">Printed / cancelled date<input aria-label="History date" type="date" value={date}
        onChange={e => { setDate(e.target.value); setPage(0); }} className="mt-1 block rounded border border-line bg-ink p-3" /></label>
      <button className="self-end rounded border border-line px-4 py-3" onClick={() => { setCode(""); setDate(""); setPage(0); }}>Clear filters</button>
    </div>
    {loading && <p role="status">Loading history…</p>}
    {error && <p role="alert">{error}</p>}
    {!loading && !error && result && <>
      {!result.entries.length && <p>No completed flights match these filters.</p>}
      {result.entries.map(entry => <FlightRequestCard key={entry.id} entry={entry} restaurantId={restaurantId} />)}
      <div className="flex gap-3"><button className="rounded border border-line px-4 py-3 disabled:opacity-40" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
        <button className="rounded border border-line px-4 py-3 disabled:opacity-40" disabled={!result.hasMore} onClick={() => setPage(page + 1)}>Next</button></div>
    </>}
  </section>;
}
