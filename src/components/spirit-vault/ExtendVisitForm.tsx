"use client";

import { useState } from "react";
import { extendGuestVisit } from "@/app/admin/spirit-vault/queue/actions";

// Bartender adds the one extra hour to a guest's visit using the 6-character code
// on the guest's phone. The server allows one extension per visit, today only.
export function ExtendVisitForm({ restaurantId }: { restaurantId: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const clean = code.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 6);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (clean.length !== 6 || busy) return;
    setBusy(true);
    setMsg(null);
    const r = await extendGuestVisit(restaurantId, clean);
    setBusy(false);
    if (r.error) setMsg({ ok: false, text: r.error });
    else {
      const until = r.until ? new Date(r.until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
      setMsg({ ok: true, text: `Extra hour added. Visit ${clean} now runs until ${until}. The guest can refresh the Vault.` });
      setCode("");
    }
  }

  return (
    <section className="rounded-md border border-line p-4">
      <h2 className="font-display text-xl text-copper-soft">Give a guest an extra hour</h2>
      <p className="mt-1 text-sm text-muted">Ask for the visit code on their phone. Each visit can get one extra hour.</p>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input
          aria-label="Guest visit code"
          value={clean}
          onChange={(e) => setCode(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="Visit code"
          className="w-40 rounded-md border border-line bg-transparent px-3 py-2 text-center font-mono tracking-[0.2em] text-ink dark:text-parchment"
        />
        <button type="submit" disabled={clean.length !== 6 || busy} className="rounded-md bg-copper px-4 py-2 text-sm text-ink disabled:opacity-40">
          {busy ? "Adding…" : "Add one hour"}
        </button>
      </form>
      {msg && <p role="status" className={`mt-2 text-sm ${msg.ok ? "text-copper-soft" : "text-red-400"}`}>{msg.text}</p>}
    </section>
  );
}
