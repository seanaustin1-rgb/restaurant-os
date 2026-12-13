"use client";
import { menuFlight, ozLabel } from "@/lib/spirit-vault/flight-pricing";
import { useState, useRef } from "react";
import { echoMat, type MatPour } from "@/lib/spirit-vault/echo-mat";
import { FlightGuide } from "./FlightGuide";
export type Bottle = MatPour & {
  menu: { priceUsd: number; pourSizeOz: number };
  slug: string;
  category: string;
};
const button =
  "rounded-lg border border-copper-dim px-3 py-2 text-sm text-copper-soft disabled:opacity-40";
export function GuestFlight({
  bottles,
  start,
}: {
  bottles: Bottle[];
  start?: string;
}) {
  const [picks, set] = useState(() =>
    bottles.filter((b) => b.slug === start).slice(0, 1),
  );
  const [term, search] = useState("");
  const [category, filter] = useState("");
  const [title, rename] = useState("My tasting flight");
  const [guided, guide] = useState(true);
  const review = useRef<HTMLDialogElement>(null);
  const results = bottles.filter(
    (b) =>
      (!category || b.category === category) &&
      !picks.includes(b) &&
      [b.name, b.category, b.style, ...b.topNotes]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase().trim()),
  );
  const [limit, more] = useState(8);
  const categories = [...new Set(bottles.map((b) => b.category))].sort();
  const quote = menuFlight(picks.map((p) => p.menu));
  const summary = ozLabel(quote.size) + " each · $" + quote.total.toFixed(2);
  const mat = () =>
    echoMat({
      name: title.trim() || "My tasting flight",
      venueName: "Spirit Vault",
      pours: picks,
    });
  function move(i: number) {
    const copy = [...picks];
    [copy[i - 1], copy[i]] = [copy[i], copy[i - 1]];
    set(copy);
  }
  return (
    <section
      id="build"
      className="mt-6 scroll-mt-4 rounded-xl border border-line bg-surface p-4"
    >
      <h2 className="font-display text-2xl text-copper-soft">
        Build your own flight
      </h2>
      <p className="mt-1 text-sm text-muted">
        Choose 2–5 pours. Flights of three or four are ¾ oz each. Show your
        lineup to the bartender to confirm availability and price.
      </p>
      <div aria-live="polite" className="my-3 text-sm text-copper-soft">
        {picks.length} of 5 selected {picks.length >= 2 && " · " + summary}
      </div>
      {picks.map((b, i) => (
        <div
          key={b.slug}
          className="flex items-center gap-2 border-t border-line py-2 text-sm"
        >
          <span className="flex-1">
            {i + 1}. {b.name}
          </span>
          {i > 0 && (
            <button
              className={button}
              aria-label={"Move up " + b.name}
              onClick={() => move(i)}
            >
              ↑
            </button>
          )}
          <button
            className={button}
            aria-label={"Remove " + b.name}
            onClick={() => set(picks.filter((x) => x !== b))}
          >
            Remove
          </button>
        </div>
      ))}
      {picks.length >= 2 && (
        <div className="my-4 space-y-2">
          <input
            aria-label="Flight name"
            maxLength={54}
            className="w-full rounded-lg border border-line bg-ink p-3"
            value={title}
            onChange={(e) => rename(e.target.value)}
          />
          <button
            className="w-full rounded-lg bg-copper-soft p-3 font-semibold text-ink"
            onClick={() => review.current?.showModal()}
          >
            Review &amp; print placemat
          </button>
          <dialog
            ref={review}
            className="max-h-[90dvh] overflow-auto fixed inset-0 z-50 m-auto w-[94vw] max-w-lg rounded-xl border border-line bg-ink p-5 text-ink-text shadow-2xl"
          >
            <h3 className="font-display text-xl">
              {title || "My tasting flight"}
            </h3>
            <p>{summary}</p>
            {picks.map((b, i) => (
              <p className="my-3" key={b.slug}>
                {i + 1}. {b.name}
              </p>
            ))}
            <p className="mb-4 text-sm text-muted">
              Show this to your server. No order has been placed.
            </p>
            <button className={button} onClick={() => review.current?.close()}>
              Edit
            </button>{" "}
            <button
              className={button}
              onClick={() => {
                const url = URL.createObjectURL(
                  new Blob([mat()], { type: "text/html" }),
                );
                window.open(url, "_blank", "noopener");
                setTimeout(() => URL.revokeObjectURL(url), 60000);
              }}
            >
              Open print view ↗
            </button>
          </dialog>
        </div>
      )}
      {picks.length < 5 && (
        <>
          {picks.length < 4 && (
            <>
              <button
                className={button + " w-full"}
                onClick={() => guide(!guided)}
              >
                {guided
                  ? "I know what I want · Search instead"
                  : "Help me choose"}
              </button>
              {guided && (
                <FlightGuide
                  key={picks.map((p) => p.slug).join(",")}
                  bottles={bottles}
                  picks={picks}
                  accept={(a) => {
                    set(a);
                    guide(false);
                    search("");
                    filter("");
                    document.getElementById("build")?.scrollIntoView();
                  }}
                />
              )}
            </>
          )}
          {(!guided || picks.length >= 4) && (
            <>
              <input
                type="search"
                placeholder="Search bottles or tasting notes"
                aria-label="Search bottles"
                value={term}
                onChange={(e) => {
                  search(e.target.value);
                  more(8);
                }}
                className="w-full rounded-lg border border-line bg-ink p-3"
              />
              <select
                aria-label="Spirit category"
                className="my-2 w-full rounded-lg border border-line bg-ink p-3"
                value={category}
                onChange={(e) => {
                  filter(e.target.value);
                  more(8);
                }}
              >
                <option value="">All spirits</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              {!results.length && (
                <p className="p-3 text-sm">
                  No more matches. Try another category or search.
                </p>
              )}
              {results.slice(0, limit).map((b) => (
                <button
                  key={b.slug}
                  className="flex w-full items-center gap-3 border-t border-line py-3 text-left"
                  onClick={() => {
                    guide(false);
                    set([...picks, b]);
                    if (picks.length === 4)
                      document.getElementById("build")?.scrollIntoView();
                  }}
                >
                  <span className="flex-1">
                    {b.name}
                    <small className="block text-muted">
                      {b.style} · {b.topNotes.slice(0, 3).join(" · ")}
                    </small>
                  </span>
                  <span className="text-copper-soft">+ Add</span>
                </button>
              ))}
              {results.length > limit && (
                <button className={button} onClick={() => more(limit + 12)}>
                  Show more
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
