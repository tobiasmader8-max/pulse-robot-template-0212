import { useState } from "react";
import { toast } from "sonner";
import { Card, Choice, Hint, NumField } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { saveGoal } from "@/lib/goal";
import { fmt, KCAL_PER_G, targetsFrom, type GoalConfig } from "@/lib/nutrition";

const ROWS = [["protein", "Eiweiß"], ["carbs", "Kohlenhydrate"], ["fat", "Fett"]] as const;
/** undefined heißt: Feld ist gerade leer. */
type Draft = { [K in keyof Omit<GoalConfig, "mode" | "pct">]: number | undefined } & Pick<GoalConfig, "mode"> & { pct: Partial<GoalConfig["pct"]> };

export function GoalCard({ goal, weight }: { goal: GoalConfig; weight?: number }) {
  const [g, setG] = useState<Draft>(goal);
  const [kg, setKg] = useState(weight);
  const set = (x: Partial<Draft>) => setG((old) => ({ ...old, ...x }));
  const byKg = g.mode === "kg";
  const total = ROWS.reduce((a, [k]) => a + (g.pct[k] ?? 0), 0);

  const problem = !g.kcal || g.kcal > 20_000 ? "Kalorien fehlen"
    : byKg && (!kg || kg > 500) ? "Gewicht fehlt"
    : byKg && g.proteinPerKg === undefined ? "Eiweiß pro kg fehlt"
    : byKg && (g.carbShare === undefined || g.carbShare > 100) ? "Verteilung muss zwischen 0 und 100 % liegen"
    : byKg && g.proteinPerKg! * kg! * KCAL_PER_G.protein > g.kcal ? "Das Eiweiß allein ergibt mehr Kalorien als das Tagesziel"
    : !byKg && Math.abs(total - 100) > 0.01 ? `Summe ${fmt(total, 1)} %, nötig sind 100 %`
    : undefined;
  const result = problem ? undefined : targetsFrom(g as GoalConfig, kg);

  const save = async () => {
    // Eine leere Angabe der gerade nicht gewählten Art fällt auf den alten Wert zurück.
    const pctOk = Math.abs(total - 100) <= 0.01;
    await saveGoal({
      mode: g.mode, kcal: g.kcal!,
      proteinPerKg: g.proteinPerKg ?? goal.proteinPerKg,
      carbShare: g.carbShare !== undefined && g.carbShare <= 100 ? g.carbShare : goal.carbShare,
      pct: pctOk ? { protein: g.pct.protein ?? 0, carbs: g.pct.carbs ?? 0, fat: g.pct.fat ?? 0 } : goal.pct,
    }, byKg ? kg : undefined);
    toast("Ziel gespeichert");
  };

  return (
    <Card className="grid gap-4">
      <NumField label="Kalorien pro Tag" suffix="kcal" value={g.kcal} onValue={(kcal) => set({ kcal })} />
      <Choice<GoalConfig["mode"]> label="Verteilung" value={g.mode} onChange={(mode) => set({ mode })}
        options={[{ value: "kg", label: "Eiweiß pro kg" }, { value: "percent", label: "Nur Prozent" }]} />
      {byKg ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Gewicht" suffix="kg" value={kg} onValue={setKg} />
            <NumField label="Eiweiß pro kg" suffix="g" value={g.proteinPerKg} onValue={(proteinPerKg) => set({ proteinPerKg })} />
          </div>
          <div>
            <p className="mb-2 text-sm text-muted-foreground">Restliche Kalorien aufteilen</p>
            <div className="grid grid-cols-2 gap-3">
              <NumField label="Kohlenhydrate" suffix="%" value={g.carbShare} onValue={(carbShare) => set({ carbShare })} />
              <NumField label="Fett" suffix="%" value={g.carbShare === undefined ? undefined : Math.max(0, 100 - g.carbShare)}
                onValue={(fat) => fat !== undefined && fat <= 100 && set({ carbShare: 100 - fat })} />
            </div>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {ROWS.map(([k, label]) => <NumField key={k} label={label} suffix="%" className="pr-8" value={g.pct[k]} onValue={(v) => setG((old) => ({ ...old, pct: { ...old.pct, [k]: v } }))} />)}
        </div>
      )}
      <div aria-live="polite">
        {result ? (
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">Ergebnis pro Tag</caption>
            <tbody>
              {ROWS.map(([k, label]) => (
                <tr key={k} className="border-t text-right">
                  <th scope="row" className="py-2 text-left font-medium">{label}</th>
                  <td className="text-muted-foreground">{k === "protein" && kg ? `${fmt(result.protein / kg, 2)} g pro kg` : ""}</td>
                  <td className="w-16 text-muted-foreground">{fmt((result[k] * KCAL_PER_G[k] * 100) / result.kcal)} %</td>
                  <td className="w-16 font-medium">{fmt(result[k])} g</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Hint>{problem}</Hint>}
      </div>
      <Button className="h-12 text-base" disabled={!result} onClick={save}>Speichern</Button>
    </Card>
  );
}
