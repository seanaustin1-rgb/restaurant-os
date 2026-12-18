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
  return <div className="menu-print-controls space-y-3 rounded-lg border border-line bg-surface p-4 text-ink-text">
    <p className="text-sm">Letter · Portrait · Actual size · Browser headers and footers off. Confirm only after replacing the old menus.</p>
    <button disabled={blocked || pending} className="rounded-md bg-copper-soft px-4 py-3 font-semibold text-ink disabled:opacity-40"
      onClick={() => { setAttempted(true); window.print(); }}>Print menu</button>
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
