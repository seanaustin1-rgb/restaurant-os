"use client";
import { useEffect, useState } from "react";
import { flushVisitDraft } from "@/lib/spirit-vault/visit-client";
export function VisitNotice({ expiresAt }: { expiresAt: string }) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const update = () => {
      const left = Date.parse(expiresAt) - Date.now(); setMinutes(Math.max(0, Math.ceil(left / 60000)));
      if (left <= 0) window.location.assign("/vault?gate=visit-expired");
    };
    update(); const timer = setInterval(update, 30000); return () => clearInterval(timer);
  }, [expiresAt]);
  return <aside className="my-4 rounded-lg border border-copper-dim p-3 text-sm">
    <p>Four-hour restaurant visit{minutes != null ? ` · ${minutes} minutes remaining` : ""}</p>
    <a className="mt-2 inline-block min-h-[44px] py-3 text-copper-soft underline" href="/vault/join" onClick={async e => {
      e.preventDefault(); setError("");
      if (await flushVisitDraft()) window.location.assign("/vault/join");
      else setError("Your latest selection could not be saved. Please try again before leaving this page.");
    }}>Save this visit with your email →</a>
    {error && <p role="alert">{error}</p>}
    <p className="text-xs text-muted">Signing up saves your history. It does not extend this visit's access.</p>
  </aside>;
}
