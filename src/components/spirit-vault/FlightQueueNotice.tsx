"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export function FlightQueueNotice({ restaurantId }: { restaurantId: string }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch(`/admin/spirit-vault/queue/status?count=1&restaurantId=${encodeURIComponent(restaurantId)}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!controller.signal.aborted) setCount(data.pending);
      } catch { if (!controller.signal.aborted) setCount(null); }
    };
    refresh(); const interval = setInterval(refresh, 10000);
    window.addEventListener("focus", refresh); document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); clearInterval(interval); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [restaurantId]);
  return <aside aria-live="polite" className={`rounded-lg border p-4 ${count ? "border-copper-dim bg-copper/10" : "border-line"}`}>
    <Link className="block py-2 font-semibold text-copper-soft" href={`/admin/spirit-vault/queue?restaurantId=${encodeURIComponent(restaurantId)}`}>
      {count == null ? "Check flight queue — status unavailable" : count ? `🔔 ${count} flight${count === 1 ? "" : "s"} waiting to print →` : "Flight queue · No flights waiting"}
    </Link>
  </aside>;
}
