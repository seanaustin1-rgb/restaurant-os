"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markMenuPrinted } from "@/app/admin/spirit-vault/menu/actions";

export function MenuPrintControls({ restaurantId, signature, blocked }: { restaurantId: string; signature: string; blocked: boolean }) {
  const [attempted, setAttempted] = useState(false);
  const [replaced, setReplaced] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <div className="space-y-3 rounded-lg border border-line bg-surface p-4 text-ink-text">
    <p className="text-sm">Opens the two-sided legal menu (8.5 × 14) in a new tab with its own Print button. Confirm only after replacing the old menus.</p>
    <button disabled={blocked || pending} className="rounded-md bg-copper-soft px-4 py-3 font-semibold text-ink disabled:opacity-40"
      onClick={() => { setAttempted(true); window.open(`/admin/spirit-vault/menu/print?restaurantId=${encodeURIComponent(restaurantId)}&version=${signature}`, "_blank", "noopener"); }}>Open &amp; print menu ↗</button>
    {attempted && <>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={replaced} onChange={event => setReplaced(event.target.checked)} />
        I printed this version and replaced the old menus.</label>
      <button disabled={!replaced || pending || blocked} className="rounded-md border border-copper-dim px-4 py-3 text-copper-soft disabled:opacity-40"
        onClick={() => startTransition(async () => {
          const result = await markMenuPrinted(restaurantId, signature);
          setMessage(result.error ?? "Printed version confirmed for this venue.");
          if (!result.error) router.refresh();
        })}>{pending ? "Confirming…" : "Confirm menus replaced"}</button>
    </>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </div>;
}
