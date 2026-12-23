"use client";

import { useState } from "react";

// Shown when a guest reaches the digital vault without today's access. The vault is
// unlocked on-site by scanning the code on today's tasting placemat; the manual
// entry is a fallback for when the camera won't cooperate.
export function VaultGate({ expired = false, visitMode = false, visitExpired = false }: { expired?: boolean; visitMode?: boolean; visitExpired?: boolean }) {
  const [code, setCode] = useState("");
  const clean = code.toUpperCase().replace(/[^0-9A-Z]/g, "");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (clean.length >= 4) window.location.href = `/v/${clean}`;
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="font-mono text-xs uppercase tracking-[0.28em] text-copper-soft">Echo’s Reserve · Spirit Vault</div>
      <h1 className="mt-3 font-display text-3xl text-ink dark:text-parchment">
        {visitExpired ? "Your four-hour visit has ended" : expired ? "That code has expired" : "Welcome to the Vault"}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        {visitExpired ? "Still at the bar? Your bartender can add one extra hour. Open the Vault page to see your visit code." : expired ? "Scan the QR on today’s table card to keep exploring." : "Browse every bottle behind the bar and build a tasting flight from your seat."}
      </p>
      <ol className="mt-6 list-decimal space-y-2 pl-5 text-left text-sm text-ink dark:text-parchment">
        <li><strong>Scan the QR code</strong> on today’s table card with your phone’s camera.</li>
        <li>No card nearby? <strong>Ask your bartender</strong> for today’s code and enter it below.</li>
      </ol>

      <form onSubmit={submit} className="mt-8 w-full">
        <label htmlFor="daycode" className="font-mono text-[11px] uppercase tracking-[0.18em] text-copper-soft">
          Today’s code
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="daycode"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="Today’s code"
            className="flex-1 rounded-md border border-line bg-transparent px-3 py-2 text-center font-mono text-lg tracking-[0.2em] text-ink outline-none focus:border-copper dark:text-parchment"
          />
          <button
            type="submit"
            disabled={clean.length < 4}
            className="rounded-md bg-copper px-4 py-2 font-mono text-sm text-ink disabled:opacity-40"
          >
            Open
          </button>
        </div>
      </form>

      <p className="mt-8 text-sm text-muted">
        {visitMode ? "Keep your visit history:" : "Echo's Reserve member?"}{" "}
        <a href="/vault/join" className="text-copper-soft underline underline-offset-4 hover:text-copper">
          Sign in
        </a>{" "}
        {visitMode ? " with your email." : " for membership access."}
      </p>
    </main>
  );
}
