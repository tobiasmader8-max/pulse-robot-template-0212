import { useState } from "react";
import { TextButton } from "./kit";
import { fmtNutrient, MAIN_KEYS, metaOf, MICRO_KEYS, scale, type NutrientKey, type Nutrients } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

/** Aus wie vielen Posten eine Summe stammt. Leer, wenn alle eine Angabe haben. */
export const coverage = (known: number | undefined, count: number, what = "Einträgen") => (count && known && known < count ? `aus ${known} von ${count} ${what}` : undefined);

/** Nährwerttabelle, die Überschrift kommt vom Abschnitt darum. */
export function NutritionTable({ base, baseLabel, factor, amountLabel, from, eatenOnly }: { /** Vitamine und Mineralstoffe nur, wenn etwas davon gegessen wurde, ohne Knopf für alle */ eatenOnly?: boolean; base: Nutrients; /** Bei Summen: wie viele Posten je Nährstoff eine Angabe haben */ from?: { known: Partial<Record<NutrientKey, number>>; count: number; what?: string }; baseLabel: string; factor?: number; amountLabel?: string }) {
  const [all, setAll] = useState(false);
  const mine = factor === undefined ? undefined : scale(base, factor);
  const micros = MICRO_KEYS.filter((k) => base[k] !== undefined && (!eatenOnly || fmtNutrient(k, base[k]) !== fmtNutrient(k, 0)));
  const keys = [...MAIN_KEYS, ...(all ? MICRO_KEYS : micros)];
  return (
    <div className="rounded-2xl border bg-card px-4 py-1">
      <table className="w-full text-sm">
        <caption className="sr-only">Nährwerte</caption>
        <thead>
          <tr className="border-b text-right align-bottom text-muted-foreground">
            <th className="py-2 text-left font-normal"><span className="sr-only">Nährstoff</span></th>
            <th className="w-[30%] py-2 font-normal">{baseLabel}</th>
            {mine && <th className="w-[30%] py-2 font-semibold text-foreground">{amountLabel}</th>}
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k} className="border-b text-right tabular-nums last:border-0">
              <th scope="row" className={cn("py-2 text-left font-normal", metaOf(k).indent ? "pl-4 text-muted-foreground" : "font-medium")}>{metaOf(k).label}{from && coverage(from.known[k], from.count, from.what) && <span className="block text-muted-foreground">{coverage(from.known[k], from.count, from.what)}</span>}</th>
              <td className="whitespace-nowrap py-2 pl-2 text-muted-foreground">{fmtNutrient(k, base[k])}</td>
              {mine && <td className="py-2 font-medium">{base[k] === undefined ? <span aria-label="keine Angabe">–</span> : fmtNutrient(k, mine[k])}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {!eatenOnly && micros.length < MICRO_KEYS.length && (
        <TextButton onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Fehlende Vitamine und Mineralstoffe ausblenden" : "Alle Vitamine und Mineralstoffe zeigen"}</TextButton>
      )}
    </div>
  );
}
