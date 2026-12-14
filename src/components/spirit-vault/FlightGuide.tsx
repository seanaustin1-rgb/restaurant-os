"use client";
import { families, flavors } from "@/lib/spirit-vault/flight-guide";
import type { GuestBottle } from "@/lib/spirit-vault/flight-bottle";

export function FlightGuide({ bottles, family, flavor, chooseFamily, chooseFlavor }: {
  bottles: GuestBottle[]; family: number; flavor: number;
  chooseFamily: (n: number) => void; chooseFlavor: (n: number) => void;
}) {
  const available = bottles.filter(b => families[family].pattern.test(b.category));
  const button = "min-h-[44px] rounded-lg border border-copper-dim px-3 py-2 text-sm";
  return <div className="my-4 space-y-3">
    <label className="block text-sm">What would you like to explore?
      <select aria-label="Spirit category" value={family} onChange={e => chooseFamily(+e.target.value)}
        className="mt-2 w-full rounded-lg border border-line bg-ink p-3">
        {families.map((f, i) => <option key={f.label} value={i}>{f.label}</option>)}
      </select>
    </label>
    <fieldset><legend className="mb-2 text-sm">What tastes good to you?</legend>
      <div className="flex flex-wrap gap-2">
        <button className={button} aria-pressed={flavor === 5} onClick={() => chooseFlavor(5)}>Any flavor</button>
        {flavors.slice(0, 5).map((f, i) => available.some(b => b.topNotes.some(n => f.pattern?.test(n))) &&
          <button key={f.label} className={button + (flavor === i ? " bg-copper-soft text-ink" : " text-copper-soft")}
            aria-pressed={flavor === i} onClick={() => chooseFlavor(i)} title={f.hint}>{f.label}</button>)}
      </div>
    </fieldset>
  </div>;
}
