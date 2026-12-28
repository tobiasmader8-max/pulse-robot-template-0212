import { useState } from "react";
import { TextButton } from "./kit";
import { fmtNutrient, MAIN_KEYS, metaOf, MICRO_KEYS, scale, type Nutrients } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

/** Nährwerttabelle im Satz der Packungsrückseite. */
export function NutritionTable({ base, baseLabel, factor, amountLabel }: { base: Nutrients; baseLabel: string; factor?: number; amountLabel?: string }) {
  const [all, setAll] = useState(false);
  const mine = factor === undefined ? undefined : scale(base, factor);
  const micros = MICRO_KEYS.filter((k) => base[k] !== undefined);
  const keys = [...MAIN_KEYS, ...(all ? MICRO_KEYS : micros)];
  return (
    <div className="rounded-2xl border bg-card px-4 pb-1 pt-4">
      <table className="w-full text-sm">
        <caption className="border-b-4 border-foreground pb-2 text-left text-base font-semibold">Nährwerte</caption>
        <thead>
          <tr className="border-b border-foreground text-right align-bottom text-muted-foreground">
            <th className="py-2 text-left font-normal"><span className="sr-only">Nährstoff</span></th>
            <th className="w-[30%] py-2 font-normal">{baseLabel}</th>
            {mine && <th className="w-[30%] py-2 font-semibold text-foreground">{amountLabel}</th>}
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k} className={cn("border-b text-right tabular-nums last:border-0", k === MICRO_KEYS[0] || (!all && k === micros[0]) ? "border-t-2 border-t-foreground" : "")}>
              <th scope="row" className={cn("py-2 text-left font-normal", metaOf(k).indent ? "pl-4 text-muted-foreground" : "font-medium")}>{metaOf(k).label}</th>
              <td className="py-2 text-muted-foreground">{fmtNutrient(k, base[k])}</td>
              {mine && <td className="py-2 font-medium">{base[k] === undefined ? <span aria-label="keine Angabe">–</span> : fmtNutrient(k, mine[k])}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {micros.length < MICRO_KEYS.length && (
        <TextButton onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Fehlende Vitamine und Mineralstoffe ausblenden" : "Alle Vitamine und Mineralstoffe zeigen"}</TextButton>
      )}
    </div>
  );
}
