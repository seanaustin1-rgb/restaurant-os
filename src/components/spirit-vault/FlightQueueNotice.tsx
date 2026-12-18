"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { startQueuePolling } from "@/lib/spirit-vault/queue-polling";

export function FlightQueueNotice({ restaurantId }: { restaurantId: string }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    const reader = startQueuePolling<{ pending: number }>(`/admin/spirit-vault/queue/status?count=1&restaurantId=${encodeURIComponent(restaurantId)}`,
      data => setCount(data.pending), () => setCount(null));
    return () => reader.stop();
  }, [restaurantId]);
  return <aside aria-live="polite" className={`rounded-lg border p-4 ${count ? "border-copper-dim bg-copper/10" : "border-line"}`}>
    <Link className="block py-2 font-semibold text-copper-soft" href={`/admin/spirit-vault/queue?restaurantId=${encodeURIComponent(restaurantId)}`}>
      {count == null ? "Check flight queue — status unavailable" : count ? `🔔 ${count} flight${count === 1 ? "" : "s"} waiting to print →` : "Flight queue · No flights waiting"}
    </Link>
  </aside>;
}
