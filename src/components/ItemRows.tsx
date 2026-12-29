import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Card, Field, NumField, Total } from "@/components/kit";
import { coverage } from "@/components/NutritionTable";
import { Button } from "@/components/ui/button";
import { newId, type Item } from "@/lib/db";
import { fmt, nutrientsOf, sum } from "@/lib/nutrition";

export type Row = Omit<Item, "amount"> & { id: string; amount: number | undefined };
export const toRows = (items: Item[]): Row[] => items.map((i) => ({ ...i, id: newId() }));

/** Erkannte Lebensmittel prüfen, ändern und eintragen. */
export function ItemRows({ rows, setRows, note, onAdd }: { rows: Row[]; setRows: (change: (old: Row[]) => Row[]) => void; note: string; onAdd: (items: Item[]) => Promise<unknown> }) {
  const [saving, setSaving] = useState(false);
  const valid = rows.filter((r): r is Row & { amount: number } => !!r.amount);
  const all = sum(valid.map(nutrientsOf)), from = coverage(all.known.kcal, all.count);
  const change = (id: string, x: Partial<Row>) => setRows((old) => old.map((r) => (r.id === id ? { ...r, ...x } : r)));
  return (
    <Card className="grid gap-4">
      <Total kcal={all.total.kcal} detail={from ? `${note}, ${from}` : note} />
      <ul className="divide-y border-y">
        {rows.map((r) => {
          const n = r.amount ? nutrientsOf({ ...r, amount: r.amount }) : {};
          const g = ([["KH", n.carbs], ["Eiweiß", n.protein], ["Fett", n.fat]] as const).filter(([, v]) => v !== undefined).map(([k, v]) => `${k} ${fmt(v!)} g`);
          const factor = (r.amount ?? 0) / r.baseAmount;
          return (
            <li key={r.id} className="py-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1"><Field hideLabel label="Name" value={r.name} onChange={(e) => change(r.id, { name: e.target.value })} /></div>
                  <div className="w-24 shrink-0"><NumField hideLabel label={r.unit === "portion" ? "Portionen" : "Menge"} suffix={r.unit === "portion" ? "×" : r.unit} max={10_000} className="pr-8 text-right tabular-nums" value={r.amount} onValue={(amount) => change(r.id, { amount })} /></div>
                  <button type="button" aria-label={`${r.name} entfernen`} className="-mr-3 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground" onClick={() => setRows((old) => old.filter((x) => x.id !== r.id))}><Trash2 className="size-4" strokeWidth={1.5} /></button>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="w-28 shrink-0"><NumField hideLabel label={`Kalorien ${r.name}`} suffix="kcal" max={20_000} inputMode="numeric" className="h-11 pr-12 text-right tabular-nums" disabled={!factor}
                    value={n.kcal === undefined ? undefined : Math.round(n.kcal)} onValue={(v) => change(r.id, { base: { ...r.base, kcal: v === undefined ? undefined : v / factor } })} /></div>
                  <p className="min-w-0 text-sm tabular-nums text-muted-foreground">{g.join(", ")}</p>
                </div>
            </li>
          );
        })}
      </ul>
      <Button className="h-12 text-base" disabled={saving || valid.length !== rows.length || valid.some((r) => r.amount > 10_000)} onClick={async () => {
        setSaving(true);
        try {
          await onAdd(valid.map(({ id: _, ...r }) => ({ ...r, base: JSON.parse(JSON.stringify(r.base)) as Item["base"], name: r.name.trim() || "Eintrag" })));
        } finally {
          setSaving(false);
        }
      }}>Eintragen</Button>
    </Card>
  );
}
