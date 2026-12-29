import { useState } from "react";
import { toast } from "sonner";
import { Card, Choice, Select, Hint, NumField } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { saveGoal } from "@/lib/goal";
import { DAY_LABEL, DAY_TYPES, fmt, goalFromTargets, KCAL_PER_G, targetsFrom, type DayType, type GoalConfig, type Goals } from "@/lib/nutrition";

const ROWS = [["protein", "Eiweiß"], ["carbs", "Kohlenhydrate"], ["fat", "Fett"]] as const;
/** undefined heißt: Feld ist gerade leer. */
type Draft = { [K in keyof Omit<GoalConfig, "mode" | "pct" | "grams">]: number | undefined } & Pick<GoalConfig, "mode"> & { pct: Partial<GoalConfig["pct"]>; grams: Partial<GoalConfig["grams"]> };

type Edit = { g: Draft; kg?: number };

export function GoalCard({ goals, weight, initial }: { goals: Goals; weight?: number; initial: string | null }) {
  const [type, setType] = useState<DayType>(DAY_TYPES.find((t) => t === initial) ?? "rest");
  // Ungespeichertes je Tagesart, damit der Wechsel zu einer anderen nichts verwirft.
  const [open, setOpen] = useState<Partial<Record<DayType, Edit>>>({});
  const saved = { g: goals[type], kg: weight };
  const change = (next: Edit) => setOpen((old) => ({ ...old, [type]: JSON.stringify(next) === JSON.stringify(saved) ? undefined : next }));
  return (
    <Card className="grid gap-4">
      <Select<DayType> label="Tagesart" value={type} onChange={setType} options={DAY_TYPES.map((t) => ({ value: t, label: open[t] ? `${DAY_LABEL[t]}, geändert` : DAY_LABEL[t] }))} />
      <GoalForm key={type} type={type} goal={goals[type]} edit={open[type] ?? saved} changed={!!open[type]} onChange={change} onSaved={() => setOpen((old) => ({ ...old, [type]: undefined }))} />
    </Card>
  );
}

function GoalForm({ type, goal, edit, changed, onChange, onSaved }: { type: DayType; goal: GoalConfig; edit: Edit; changed: boolean; onChange: (e: Edit) => void; onSaved: () => void }) {
  const { g, kg } = edit;
  const setG = (f: (old: Draft) => Draft) => onChange({ g: f(g), kg });
  const setKg = (next?: number) => onChange({ g, kg: next });
  const set = (x: Partial<Draft>) => setG((old) => ({ ...old, ...x }));
  const byKg = g.mode === "kg", byGrams = g.mode === "grams";
  const total = ROWS.reduce((a, [k]) => a + (g.pct[k] ?? 0), 0);

  const problem = !g.kcal || g.kcal > 20_000 ? "Kalorien fehlen"
    : byGrams && (g.grams.protein === undefined || g.grams.fat === undefined) ? "Eiweiß oder Fett fehlt"
    : byGrams && g.grams.protein! * KCAL_PER_G.protein + g.grams.fat! * KCAL_PER_G.fat > g.kcal ? "Eiweiß und Fett ergeben mehr Kalorien als das Tagesziel"
    : byKg && (!kg || kg > 500) ? "Gewicht fehlt"
    : byKg && g.proteinPerKg === undefined ? "Eiweiß pro kg fehlt"
    : byKg && (g.carbShare === undefined || g.carbShare > 100) ? "Verteilung muss zwischen 0 und 100 % liegen"
    : byKg && g.proteinPerKg! * kg! * KCAL_PER_G.protein > g.kcal ? "Das Eiweiß allein ergibt mehr Kalorien als das Tagesziel"
    : g.mode === "percent" && Math.abs(total - 100) > 0.01 ? `Summe ${fmt(total, 1)} %, nötig sind 100 %`
    : undefined;
  const result = problem ? undefined : targetsFrom(g as GoalConfig, kg);

  // Beim Wechsel der Art die aktuellen Mengen mitnehmen, damit das Ziel nicht springt.
  const setMode = (mode: GoalConfig["mode"]) => {
    if (!result) return set({ mode });
    const rest = result.carbs * KCAL_PER_G.carbs + result.fat * KCAL_PER_G.fat;
    set({
      mode,
      ...(mode === "grams" && { grams: { protein: result.protein, fat: result.fat } }),
      ...(mode === "percent" && { pct: goalFromTargets(result).pct }),
      ...(mode === "kg" && rest > 0 && { carbShare: Math.round((result.carbs * KCAL_PER_G.carbs * 100) / rest) }),
      ...(mode === "kg" && kg && { proteinPerKg: Math.round((result.protein / kg) * 100) / 100 }),
    });
  };

  const save = async () => {
    // Eine leere Angabe der gerade nicht gewählten Art fällt auf den alten Wert zurück.
    const pctOk = Math.abs(total - 100) <= 0.01;
    await saveGoal(type, {
      mode: g.mode, kcal: g.kcal!,
      grams: { protein: g.grams.protein ?? goal.grams.protein, fat: g.grams.fat ?? goal.grams.fat },
      proteinPerKg: g.proteinPerKg ?? goal.proteinPerKg,
      carbShare: g.carbShare !== undefined && g.carbShare <= 100 ? g.carbShare : goal.carbShare,
      pct: pctOk ? { protein: g.pct.protein ?? 0, carbs: g.pct.carbs ?? 0, fat: g.pct.fat ?? 0 } : goal.pct,
    }, byKg ? kg : undefined);
    onSaved();
    toast(`${DAY_LABEL[type]} gespeichert`);
  };

  return (
    <div className="grid gap-4">
      <NumField label="Kalorien pro Tag" suffix="kcal" value={g.kcal} onValue={(kcal) => set({ kcal })} />
      <Choice<GoalConfig["mode"]> wide label="Verteilung" value={g.mode} onChange={setMode}
        options={[{ value: "grams", label: "Gramm" }, { value: "kg", label: "Eiweiß pro kg" }, { value: "percent", label: "Nur Prozent" }]} />
      {byGrams ? (
        <div>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Eiweiß" suffix="g" value={g.grams.protein} onValue={(protein) => setG((old) => ({ ...old, grams: { ...old.grams, protein } }))} />
            <NumField label="Fett" suffix="g" value={g.grams.fat} onValue={(fat) => setG((old) => ({ ...old, grams: { ...old.grams, fat } }))} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Kohlenhydrate füllen die restlichen Kalorien auf</p>
        </div>
      ) : byKg ? (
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
      {changed && <p role="status" className="text-sm">Noch nicht gespeichert</p>}
      <Button className="h-12 text-base" disabled={!result} onClick={save}>Speichern</Button>
    </div>
  );
}
