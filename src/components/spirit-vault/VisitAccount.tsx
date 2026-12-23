"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveVisitAccount, updateVisitPreferences, forgetVisit } from "@/app/vault/account/actions";
import { flightShareText } from "@/lib/spirit-vault/flight-share";
import type { QueueSnapshot } from "@/lib/spirit-vault/flight-queue.server";
import type { VisitActivity } from "@/lib/spirit-vault/visit";
export type AccountVisit = { id: string; date: string; activity: VisitActivity; flights: { reference: string; status: string; snapshot: QueueSnapshot }[] };
export function VisitAccount({ registered, displayName, marketingOptIn, showNameOnFlights, visits, hasCurrentVisit, verifiedEmail }: {
  registered: boolean; displayName: string; marketingOptIn: boolean; showNameOnFlights: boolean; visits: AccountVisit[]; hasCurrentVisit: boolean; verifiedEmail: string;
}) {
  const router = useRouter(); const [name, setName] = useState(displayName); const [marketing, setMarketing] = useState(marketingOptIn);
  const [printName, setPrintName] = useState(showNameOnFlights); const [includeName, setIncludeName] = useState(false);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const button = "min-h-[44px] rounded border border-copper-dim px-4 py-3 text-copper-soft disabled:opacity-40";
  const run = async (action: () => Promise<{ error?: string }>) => {
    if (busy) return; setBusy(true); setMessage("");
    try { const result = await action(); if (result.error) setMessage(result.error); else { setMessage("Saved."); router.refresh(); } }
    catch { setMessage("Could not save. Please try again."); } finally { setBusy(false); }
  };
  const share = async (snapshot: QueueSnapshot) => {
    const text = flightShareText(snapshot, includeName ? displayName : undefined);
    try { if (navigator.share) await navigator.share({ title: "My tasting flight", text });
      else { await navigator.clipboard.writeText(text); setMessage("Flight copied. Paste it into a message to share."); } }
    catch (e) { if (!(e instanceof Error && e.name === "AbortError")) setMessage("Sharing unavailable. Please try again."); }
  };
  return <div className="space-y-6">
    {message && <p role="status" className="rounded border border-line p-3">{message}</p>}
    <form className="space-y-4 rounded-xl border border-line bg-surface p-4" onSubmit={e => {
      e.preventDefault(); void run(() => registered ? updateVisitPreferences({ displayName: name, marketingOptIn: marketing, consentEmail: verifiedEmail, showNameOnFlights: printName })
        : saveVisitAccount({ enroll: marketing, consentEmail: verifiedEmail, displayName: name, showNameOnFlights: printName }));
    }}>
      <h2 className="font-display text-2xl">{registered ? "Your preferences" : "Save your visit"}</h2>
      <label className="block text-sm">Display name (optional)<input maxLength={60} value={name} onChange={e => setName(e.target.value)} className="mt-2 w-full rounded border border-line bg-ink p-3" /></label>
      <label className="flex gap-3 text-sm"><input type="checkbox" checked={marketing} required={!registered} onChange={e => setMarketing(e.target.checked)} />
        <span>{registered ? "Email me news, events and offers from this restaurant." : "I agree to join this restaurant's email club as part of my free account, including news, events and offers."} Email: {verifiedEmail}. I can unsubscribe at any time without losing my saved visits.</span></label>
      <label className="flex gap-3 text-sm"><input type="checkbox" checked={printName} onChange={e => setPrintName(e.target.checked)} />Show my display name on future tasting placemats.</label>
      <p className="text-xs text-muted">Verification and account messages are separate from marketing. Your account saves history; full Vault browsing still requires an active four-hour visit or membership.</p>
      <button disabled={busy} className={button}>{registered ? "Save preferences" : "Create free account & save visit"}</button>
    </form>
    {registered && hasCurrentVisit && <button className={button} disabled={busy} onClick={() => void run(() => saveVisitAccount())}>Save this visit to my account</button>}
    <section className="space-y-4"><h2 className="font-display text-2xl">My visits</h2>
      {!visits.length && <p className="text-sm text-muted">Your saved visits will appear here. Saving a visit also keeps its viewed bottles, favorites, flight draft and sent flights.</p>}
      {displayName && <label className="flex gap-3 text-sm"><input type="checkbox" checked={includeName} onChange={e => setIncludeName(e.target.checked)} />Include my display name when I share a flight.</label>}
      {visits.map(visit => <article className="space-y-3 rounded-xl border border-line bg-surface p-4" key={visit.id}>
        <h3 className="font-semibold">{visit.date}</h3>
        {visit.activity.favorites.length > 0 && <p>Favorites: {visit.activity.favorites.map(b => b.name).join(" · ")}</p>}
        {visit.activity.views.length > 0 && <details><summary className="cursor-pointer py-2">Bottles explored ({visit.activity.views.length})</summary><ul>{visit.activity.views.map(b => <li key={b.slug}>{b.name}</li>)}</ul></details>}
        {visit.activity.draft?.slugs.length ? <a className="inline-block py-3 text-copper-soft underline" href={`/vault/flights?lineup=${encodeURIComponent(visit.activity.draft.slugs.join(","))}&count=${visit.activity.draft.count}#build`}>Resume this flight draft during a visit</a> : null}
        {visit.flights.map(flight => <div key={flight.reference} className="border-t border-line pt-3">
          <p>{flight.snapshot.pours.map(p => p.name).join(" · ")}</p><p className="text-xs text-muted">{flight.status === "PRINTED" ? "Printed" : flight.status === "CANCELLED" ? "Cancelled" : "Sent to bartender"} · {flight.reference}</p>
          <button className={button + " mt-2"} onClick={() => void share(flight.snapshot)}>Share this flight</button>
        </div>)}
        <button disabled={busy} className="min-h-[44px] py-3 text-sm text-muted underline" onClick={() => { if (window.confirm("Remove this visit from your account? The restaurant keeps its operational tickets.")) void run(() => forgetVisit(visit.id)); }}>Remove from my history</button>
      </article>)}
    </section>
  </div>;
}
