"use client";
import { menuFlight } from "@/lib/spirit-vault/flight-pricing";
import { useEffect, useRef, useState } from "react";
import { scheduleVisitDraft } from "@/lib/spirit-vault/visit-client";
import { byFamily, guidedOptions, suggestFlight, tastingOrder, families, flavors } from "@/lib/spirit-vault/flight-guide";
import type { GuestBottle } from "@/lib/spirit-vault/flight-bottle";
import { FlightGuide } from "./FlightGuide";
export type Bottle = GuestBottle;
const button = "min-h-[44px] rounded-lg border border-copper-dim px-3 py-2 text-sm text-copper-soft disabled:opacity-40";
const primary = "min-h-[44px] rounded-lg bg-copper-soft px-4 py-3 font-semibold text-ink disabled:opacity-40";
export function GuestFlight({ bottles, start, initialSlugs, initialCount, trackVisit = false, savedDraft }: { bottles: Bottle[]; start?: string; initialSlugs?: string[]; initialCount?: number; trackVisit?: boolean; savedDraft?: { slugs: string[]; count: number } | null }) {
  const initial = initialSlugs && initialSlugs.length >= 1 && new Set(initialSlugs).size === initialSlugs.length
    ? initialSlugs.flatMap(slug => { const b = bottles.find(b => b.slug === slug); return b ? [b] : []; }) : [];
  const restored = initial.length >= 1 && initial.length <= 4 && initial.length === initialSlugs?.length;
  const targetCount = initialCount && [2, 3, 4].includes(initialCount) && initialCount >= initial.length ? initialCount : initial.length;
  const ready = restored && initial.length >= 2 && initial.length === targetCount;
  const [picks, setPicks] = useState(() => restored ? initial : start ? bottles.filter(b => b.slug === start).slice(0, 1)
    : savedDraft ? savedDraft.slugs.flatMap(slug => { const b = bottles.find(b => b.slug === slug); return b ? [b] : []; }).slice(0, 4) : []);
  const [count, setCount] = useState(restored ? Math.max(2, targetCount) : !start && savedDraft ? savedDraft.count : 3);
  const [family, setFamily] = useState(0);
  const [flavor, setFlavor] = useState(5);
  const [term, search] = useState("");
  const [limit, more] = useState(8);
  const [budgetOpen, showBudget] = useState(false);
  const [budget, setBudget] = useState(0);
  const [review, setReview] = useState(ready);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ reference: string; total: number } | null>(null);
  const requestKey = useRef("");
  const sending = useRef(false);
  useEffect(() => {
    if (trackVisit) scheduleVisitDraft({ kind: "draft", slugs: picks.map(p => p.slug), count });
  }, [trackVisit, picks, count]);
  const quote = menuFlight(picks.map(p => p.menu), count);
  function changePicks(next: Bottle[]) {
    setPicks(next); setReceipt(null); setError(""); requestKey.current = "";
  }
  const matches = byFamily(guidedOptions(bottles, picks, 5, 0, count, budget)).filter(b =>
    families[family].pattern.test(b.category) &&
    (!flavors[flavor].pattern || b.topNotes.some(n => flavors[flavor].pattern?.test(n))) &&
    [b.name, b.category, b.style, ...b.topNotes].join(" ").toLowerCase().includes(term.trim().toLowerCase()));
  function move(i: number, direction: number) {
    const next = [...picks]; [next[i], next[i + direction]] = [next[i + direction], next[i]]; changePicks(next);
  }
  function suggest() {
    const result = suggestFlight(bottles, picks, flavor, family, count, budget);
    if (result) changePicks(tastingOrder(result.picked));
    else setError("No complete flight fits these choices. Try a broader flavor, spirit or budget.");
  }
  async function send() {
    if (sending.current) return;
    sending.current = true; setPending(true); setError("");
    try {
      requestKey.current ||= crypto.randomUUID();
      const response = await fetch("/vault/flights/request", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slugs: picks.map(p => p.slug), expectedTotal: quote.total, requestKey: requestKey.current }) });
      const data = await response.json();
      if (!response.ok || typeof data.reference !== "string") throw new Error(data.error || "Your flight could not be sent. Please try again.");
      setReceipt({ reference: data.reference, total: data.total }); setReview(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Your flight could not be sent. Please try again."); }
    finally { sending.current = false; setPending(false); }
  }
  return <section id="build" className="mt-6 scroll-mt-4 rounded-xl border border-line bg-surface p-4">
    <h2 className="font-display text-2xl text-copper-soft">Build your own flight</h2>
    <p className="mt-1 text-sm text-muted">Choose 2–4 pours, ¾ oz each. Explore together, then send your lineup to the bar.</p>
    {receipt ? <div className="my-4 rounded-lg border border-copper-dim p-4" role="status">
      <h3 className="font-display text-xl">Your flight is in the bartender queue</h3>
      <p className="my-3 font-mono text-3xl tracking-widest">{receipt.reference}</p>
      <p>Show this code to your server · ${receipt.total.toFixed(2)}</p>
      <button className={button + " mt-4"} onClick={() => changePicks([])}>Build another flight</button>
    </div> : <>
      <div className="my-4 flex flex-wrap items-center gap-2" role="group" aria-label="Number of pours">
        {[2, 3, 4].map(n => <button key={n} className={button + (count === n ? " bg-copper/20 ring-1 ring-copper-soft" : "")} aria-pressed={count === n} disabled={pending || picks.length > n}
          onClick={() => { setCount(n); setError(""); }}>{n} pours</button>)}
        <span className="ml-auto text-sm text-copper-soft" aria-live="polite">{picks.length}/{count} · ${quote.total.toFixed(2)}</span>
      </div>
      {error && <p role="alert" className="my-3 rounded-lg border border-copper-dim p-3 text-sm">{error}</p>}
      {review ? <div className="my-4 rounded-lg border border-copper-dim p-4">
        <h3 className="font-display text-xl">Review your flight</h3>
        {picks.map((b, i) => <p className="my-3" key={b.slug}>{i + 1}. {b.name}</p>)}
        <p>{count} × ¾ oz · ${quote.total.toFixed(2)}</p>
        <p className="my-3 text-sm text-muted">Includes the tasting experience premium. Show the flight code to your server after sending.</p>
        <div className="flex flex-wrap gap-2">
          <button className={button} disabled={pending} onClick={() => setReview(false)}>Edit flight</button>
          <button className={primary} disabled={pending} onClick={send}>{pending ? "Sending…" : "Send to bartender"}</button>
        </div>
      </div> : <>
        {picks.length < count && <>
          <FlightGuide bottles={bottles} family={family} flavor={flavor}
            chooseFamily={n => { setFamily(n); setFlavor(5); more(8); }} chooseFlavor={n => { setFlavor(n); more(8); }} />
          <input type="search" aria-label="Search bottles" placeholder="Search bottles or tasting notes" value={term}
            onChange={e => { search(e.target.value); more(8); }} className="w-full rounded-lg border border-line bg-ink p-3" />
          <button className="my-3 block min-h-[44px] text-sm underline" aria-expanded={budgetOpen}
            onClick={() => showBudget(!budgetOpen)}>Budget {budget ? "· up to $" + budget : "· optional"}</button>
          {budgetOpen && <label className="mb-3 block text-sm">Maximum for the whole flight (0 = no limit)
            <input type="number" min="0" step="0.50" value={budget} onChange={e => setBudget(Math.max(0, Number(e.target.value) || 0))}
              className="mt-2 w-full rounded-lg border border-line bg-ink p-3" /></label>}
          <button className={button + " mb-3 w-full"} onClick={suggest}>{picks.length ? "Suggest remaining pours" : "Recommend a flight"}</button>
          <p className="my-2 text-xs text-muted">{matches.length} matches · Add prices include the tasting premium.</p>
          {!matches.length && <p className="py-3 text-sm">Try another spirit, flavor, search or budget.</p>}
          {matches.slice(0, limit).map(b => <button key={b.slug} className="flex w-full items-center gap-3 border-t border-line py-3 text-left"
            onClick={() => changePicks([...picks, b])}>
            <span className="min-w-0 flex-1">{b.name}<small className="block text-muted">{b.category}{b.proof ? " · " + b.proof : ""}</small>
              <small className="block text-muted">{b.topNotes.slice(0, 2).join(" · ")}</small></span>
            <span className="shrink-0 text-sm text-copper-soft">+ ${Math.max(0, menuFlight([...picks, b].map(p => p.menu), count).total - quote.total).toFixed(2)}</span>
          </button>)}
          {matches.length > limit && <button className={button} onClick={() => more(limit + 8)}>Show more</button>}
        </>}
        <div className="sticky bottom-0 z-10 mt-4 rounded-xl border border-copper-dim bg-ink p-3 shadow-xl">
          <h3 className="text-sm text-copper-soft">Your flight · {picks.length}/{count} · ${quote.total.toFixed(2)}</h3>
          {picks.length >= 2 && <button className="min-h-[44px] text-xs underline" onClick={() => changePicks(tastingOrder(picks))}>Suggest light-to-bold order</button>}
          {!picks.length && <p className="my-2 text-sm text-muted">Add a bottle above or try a recommendation.</p>}
          {picks.map((b, i) => <div className="flex items-center gap-1 border-t border-line py-2" key={b.slug}>
            <span className="min-w-0 flex-1 text-sm">{i + 1}. {b.name}</span>
            <button className={button} aria-label={"Move up " + b.name} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button className={button} aria-label={"Move down " + b.name} disabled={i === picks.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button className={button} aria-label={"Remove " + b.name} onClick={() => changePicks(picks.filter(p => p !== b))}>×</button>
          </div>)}
          <button className={primary + " mt-2 w-full"} disabled={picks.length !== count || (budget > 0 && quote.total > budget)}
            onClick={() => setReview(true)}>Review flight · ${quote.total.toFixed(2)}</button>
        </div>
      </>}
    </>}
  </section>;
}
