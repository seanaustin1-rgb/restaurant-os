import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { OPERATOR_ROLES } from "@/lib/access/roles";
import {
  FLAG_DOLLARS,
  FLAG_PCT,
  MIN_POINTS,
  WEEKS,
  loadSlowNights,
  weekdayName,
} from "@/lib/modules/slow-nights";

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export default async function SlowNightsPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  // Read-only preview for owners while marketing phase 1 is built. Nothing sends.
  const role = await prisma.userRestaurantRole.findFirst({
    where: { clerkUserId: userId, role: { in: [...OPERATOR_ROLES] } },
    select: { restaurantId: true, restaurant: { select: { name: true } } },
  });
  if (!role) redirect("/dashboard");

  const f = await loadSlowNights(role.restaurantId);
  const flagged = f.days.filter((d) => d.flagged).length;
  const forecastable = f.days.filter((d) => d.status !== "not-enough-history").length;

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div>
        <h1 className="font-display text-2xl text-copper-soft">Slow nights ahead</h1>
        <p className="mt-1 text-sm text-muted">
          {role.restaurant?.name ?? "Your business"}: the next 14 days. Each day&apos;s forecast is the
          median of its last {WEEKS} same weekdays. A day is flagged when that runs at least{" "}
          {Math.round(FLAG_PCT * 100)}% and {money(FLAG_DOLLARS)} below your average day. Nothing is
          sent from this page.
        </p>
      </div>

      {f.baseline == null ? (
        <p className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted">
          No Toast sales in the last {WEEKS} weeks yet, so there is nothing to forecast.
        </p>
      ) : (
        <>
          <p className="text-sm text-ink-text">
            Average day {money(f.baseline)} ({f.historyFrom} to {f.historyTo}).{" "}
            {forecastable === 0
              ? `Not enough history yet to forecast any of these days (needs ${MIN_POINTS} weeks of each weekday).`
              : flagged
                ? `${flagged} soft ${flagged === 1 ? "day" : "days"} ahead.`
                : forecastable < f.days.length
                  ? "No soft days ahead among the days with enough history."
                  : "No soft days ahead."}
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2 font-normal">Day</th>
                <th className="py-2 text-right font-normal">Forecast</th>
                <th className="py-2 text-right font-normal">Below average</th>
                <th className="py-2 pl-4 font-normal">Status</th>
              </tr>
            </thead>
            <tbody>
              {f.days.map((d) => (
                <tr key={d.date} className={`border-b border-line/60 ${d.flagged ? "text-copper-soft" : "text-ink-text"}`}>
                  <td className="py-2">
                    {weekdayName(d.weekday)} <span className="text-muted">{d.date.slice(5)}</span>
                  </td>
                  <td className="tnum py-2 text-right">{d.forecast == null ? "—" : money(d.forecast)}</td>
                  <td className="tnum py-2 text-right">
                    {d.gapDollars == null || d.gapDollars <= 0
                      ? "—"
                      : `${money(d.gapDollars)} (${Math.round((d.gapPct ?? 0) * 100)}%)`}
                  </td>
                  <td className="py-2 pl-4">
                    {d.status === "soft"
                      ? "Soft night"
                      : d.status === "not-enough-history"
                        ? `Not enough history (${d.samples} of ${MIN_POINTS} weeks)`
                        : "Normal"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </main>
  );
}
