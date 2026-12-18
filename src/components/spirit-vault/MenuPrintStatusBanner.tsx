"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { MenuPrintStatus } from "@/lib/spirit-vault/printed-menu";

export function MenuPrintStatusBanner({ restaurantId, initial }: { restaurantId: string; initial: MenuPrintStatus | null }) {
  const [status, setStatus] = useState(initial);
  const [unverified, setUnverified] = useState(!initial);
  const menuUrl = `/admin/spirit-vault/menu?restaurantId=${encodeURIComponent(restaurantId)}&version=${status?.revision ?? ""}`;
  useEffect(() => {
    setStatus(initial);
    setUnverified(!initial);
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await fetch(`/admin/spirit-vault/menu/status?restaurantId=${encodeURIComponent(restaurantId)}`, {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error("Status unavailable");
        const value: MenuPrintStatus = await response.json();
        if (!controller.signal.aborted) { setStatus(value); setUnverified(false); }
      } catch {
        if (!controller.signal.aborted) setUnverified(true);
      } finally { pending = false; }
    };
    const interval = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort(); clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [initial, restaurantId]);
  const review = !!status?.reviewFlights.length;
  const attention = unverified || review || status?.needsPrint;
  return (
    <section aria-label="Printed menu status" aria-live="polite"
      className={`rounded-lg border p-4 ${attention ? "border-copper-dim bg-copper/10" : "border-line bg-surface"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`font-semibold ${attention ? "text-copper-soft" : "text-health-green"}`}>
            {unverified ? "Menu status could not be checked" : review ? "House flight prices need review"
              : status?.needsPrint ? "Menu needs printing" : "Printed menu is current"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {unverified ? "Refresh before relying on the printed menu."
              : !status?.printedAt ? "No printed version has been confirmed yet."
              : status.needsPrint ? `${status.prices} price changes · ${status.added} additions · ${status.removed} removals · ${status.changed} other menu changes`
              : "Prices and availability match the last confirmed printed version."}
          </p>
          {review && <p className="mt-1 text-sm">Review and re-save {status!.reviewFlights.length} house flight(s) before printing.</p>}
        </div>
        <Link prefetch={false} href={menuUrl} className="rounded-md bg-copper-soft px-4 py-3 text-sm font-semibold text-ink">
          {review ? "Review menu" : status?.needsPrint ? "Print updated menu" : "Open & print menu"}
        </Link>
      </div>
    </section>
  );
}
