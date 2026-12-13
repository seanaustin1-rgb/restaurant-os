"use client";
import { menuFlight } from "@/lib/spirit-vault/flight-pricing";
import { useState, useRef } from "react";
import {
  guidedOptions,
  families,
  flavors,
  suggestFlight,
} from "@/lib/spirit-vault/flight-guide";
import type { Bottle } from "./GuestFlight";

export function FlightGuide({
  bottles,
  picks,
  accept,
}: {
  bottles: Bottle[];
  picks: Bottle[];
  accept: (a: Bottle[]) => void;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const [draft, edit] = useState<Bottle[]>([]);
  const [query, search] = useState("");
  const [limit, more] = useState(6);
  const [step, go] = useState(0);
  const [flavor, taste] = useState(5);
  const [family, choose] = useState(0);
  const [count, size] = useState(3);
  const [cap, budget] = useState(0);
  const [offset, shuffle] = useState(0);
  const [previous, avoid] = useState<string[]>([]);
  const button =
    "min-h-[44px] rounded-lg border border-copper-dim px-3 py-2 text-sm text-copper-soft";
  const active =
    "min-h-[44px] rounded-lg bg-copper-soft px-3 py-2 text-sm font-semibold text-ink";
  const n = Math.max(count, picks.length + 1);
  const selected = [...picks, ...draft];
  const cost = (list: Bottle[]) =>
    menuFlight(
      list.map((b) => b.menu),
      n,
    ).total;
  const subtotal = cost(selected);
  const choices =
    step === 4
      ? guidedOptions(bottles, selected, flavor, family, n, cap).filter((b) =>
          [b.name, b.style, ...b.topNotes]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        )
      : [];
  const update = (list: Bottle[]) => {
    edit(list);
    search("");
    more(6);
    anchor.current?.scrollIntoView({ block: "start" });
  };
  const get = (pool: Bottle[]) =>
    suggestFlight(pool, picks, flavor, family, n, cap, offset);
  const result =
    step === 3
      ? get(bottles.filter((b) => !previous.includes(b.slug))) || get(bottles)
      : null;
  const restart = () => {
    update([]);
    go(0);
    avoid([]);
    shuffle(0);
  };
  const advance = (s: number) => {
    avoid([]);
    shuffle(0);
    if (s < 4) update([]);
    go(s);
  };
  return (
    <div
      ref={anchor}
      className="my-4 rounded-xl border border-copper-dim bg-ink p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs uppercase tracking-widest text-copper-soft">
          {step === 4
            ? "Choose your pours"
            : step === 3
              ? "Your suggestion"
              : "Help me choose · " + (step + 1) + " of 3"}
        </span>
        {step > 0 && (
          <button
            className="px-2 py-2 text-sm underline"
            onClick={() => advance(step === 4 ? 2 : step - 1)}
          >
            Back
          </button>
        )}
      </div>
      {step === 0 && (
        <>
          <h3 className="my-3 font-display text-xl">What sounds good?</h3>
          <div className="grid grid-cols-2 gap-2">
            {flavors.map((f, i) => (
              <button
                className={button + " text-left"}
                key={f.label}
                onClick={() => {
                  taste(i);
                  advance(1);
                }}
              >
                {f.label}
                <span className="mt-1 block text-xs text-muted">{f.hint}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <h3 className="my-3 font-display text-xl">
            What would you like to try?
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {families.map((f, i) => (
              <button
                className={button}
                key={f.label}
                onClick={() => {
                  choose(i);
                  advance(2);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </>
      )}
      {step >= 2 && step !== 4 && (
        <p className="my-2 text-sm text-muted">
          {flavors[flavor].label} · {families[family].label}
        </p>
      )}
      {step === 2 && (
        <>
          <h3 className="my-3 font-display text-xl">How many pours?</h3>
          <div className="grid grid-cols-2 gap-2">
            {[3, 4]
              .filter((k) => k > picks.length)
              .map((k) => (
                <button
                  key={k}
                  aria-pressed={n === k}
                  className={n === k ? active : button}
                  onClick={() => size(k)}
                >
                  {k} × ¾ oz
                </button>
              ))}
          </div>
          <h3 className="my-3 font-display text-xl">
            Budget for the whole flight?
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {[20, 30, 40, 0].map((v) => (
              <button
                key={v}
                aria-pressed={cap === v}
                className={cap === v ? active : button}
                onClick={() => budget(v)}
              >
                {v ? "Up to $" + v : "No limit"}
              </button>
            ))}
          </div>
          <button
            className={active + " mt-4 w-full"}
            onClick={() => advance(4)}
          >
            Pick my own with help
          </button>
          <button
            className={button + " mt-2 w-full"}
            onClick={() => advance(3)}
          >
            Show my flight
          </button>
        </>
      )}
      {step === 4 && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Flavor preference"
              className="min-w-0 rounded-lg bg-surface p-2 text-sm"
              value={flavor}
              onChange={(e) => {
                taste(+e.target.value);
                search("");
                more(6);
              }}
            >
              {flavors.map((f, i) => (
                <option key={i} value={i}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Spirit family"
              className="min-w-0 rounded-lg bg-surface p-2 text-sm"
              value={family}
              onChange={(e) => {
                choose(+e.target.value);
                search("");
                more(6);
              }}
            >
              {families.map((f, i) => (
                <option key={i} value={i}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <div className="my-3 text-sm text-copper-soft" aria-live="polite">
            {selected.length} of {n} · ¾ oz each · ${subtotal.toFixed(2)}
            {cap > 0 && <> · ${Math.max(0, cap - subtotal).toFixed(2)} left</>}
          </div>
          {selected.map((b, i) => (
            <div
              key={b.slug}
              className="flex items-center justify-between gap-2 border-t border-line py-2 text-sm"
            >
              <span>
                {i + 1}. {b.name}
              </span>
              {i >= picks.length ? (
                <button
                  className={button}
                  aria-label={"Remove " + b.name}
                  onClick={() => update(draft.filter((x) => x !== b))}
                >
                  Remove
                </button>
              ) : (
                <small>Your pick</small>
              )}
            </div>
          ))}
          {selected.length === n ? (
            <button
              className={active + " mt-3 w-full"}
              onClick={() => accept(selected)}
            >
              Use my flight · ${subtotal.toFixed(2)}
            </button>
          ) : (
            <>
              <p className="my-2 text-sm text-muted">
                Change filters between pours.{" "}
                {cap > 0
                  ? "Each option leaves room to finish within budget."
                  : ""}
              </p>
              <input
                type="search"
                className="w-full rounded-lg border border-line bg-surface p-3"
                aria-label="Search matches"
                placeholder="Search within matches"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  more(6);
                }}
              />
              <p className="my-2 text-xs text-muted">
                {choices.length} matches · Price shown for the lineup after
                adding
              </p>
              {!choices.length && (
                <p className="text-sm">
                  Try a broader flavor, another spirit or a different budget.
                </p>
              )}
              {choices.slice(0, limit).map((b) => (
                <button
                  key={b.slug}
                  className="block w-full border-t border-line py-3 text-left"
                  onClick={() => update([...draft, b])}
                >
                  <span className="block">{b.name}</span>
                  <small className="block text-muted">
                    {b.topNotes.slice(0, 3).join(" · ")}
                  </small>
                  <span className="text-sm text-copper-soft">
                    + Add · ${cost([...selected, b]).toFixed(2)} total
                  </span>
                </button>
              ))}
              {choices.length > limit && (
                <button className={button} onClick={() => more(limit + 8)}>
                  More matches
                </button>
              )}
            </>
          )}
          <button className="mt-3 block text-sm underline" onClick={restart}>
            Start over
          </button>
        </>
      )}
      {step === 3 && (
        <div aria-live="polite">
          <p className="text-sm">
            {n} × ¾ oz · {cap ? "Up to $" + cap : "No limit"}
          </p>
          {result ? (
            <>
              {result.picked.map((b, i) => (
                <div className="my-3" key={b.slug}>
                  {i + 1}. {b.name}
                  <small className="block text-copper-soft">
                    {result.reasons[i]}
                  </small>
                </div>
              ))}
              <button
                className={active + " w-full"}
                onClick={() => {
                  accept(result.picked);
                  restart();
                }}
              >
                Use this flight · ${result.total.toFixed(2)}
              </button>
              <button
                className={button + " mt-2 w-full"}
                onClick={() => {
                  avoid(result.picked.slice(picks.length).map((b) => b.slug));
                  shuffle(offset + n);
                }}
              >
                Try another combination
              </button>
            </>
          ) : (
            <p className="my-3 text-sm">
              No full flight fits these choices. Try another budget or choose
              Any spirit.
            </p>
          )}
          <button
            className={button + " mt-2 w-full"}
            onClick={() => advance(4)}
          >
            Pick my own with help
          </button>
          <button className="mt-2 py-2 text-sm underline" onClick={restart}>
            Start over
          </button>
        </div>
      )}
      {picks.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          Your picks stay in the flight. These preferences guide the remaining
          pours.
        </p>
      )}
    </div>
  );
}
