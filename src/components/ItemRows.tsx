import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Card, Field, NumField } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { newId, type Item } from "@/lib/db";
import { fmt, nutrientsOf, sum } from "@/lib/nutrition";

export type Row = Omit<Item, "amount"> & { id: string; amount: number | undefined };
export const toRows = (items: Item[]): Row[] => items.map((i) => ({ ...i, id: newId() }));

/** Erkannte Lebensmittel prüfen, ändern und eintragen. */
export function ItemRows({ rows, setRows, note, onAdd }: { rows: Row[]; setRows: (change: (old: Row[]) => Row[]) => void; note: string; onAdd: (items: Item[]) => Promise<unknown> }) {
  const [saving, setSaving] = useState(false);
  const valid = rows.filter((r): r is Row & { amount: number } => !!r.amount);
  const total = sum(valid.map(nutrientsOf)).total;
  const change = (id: string, x: Partial<Row>) => setRows((old) => old.map((r) => (r.id === id ? { ...r, ...x } : r)));
  return (
    <>
      <ul className="grid gap-3">
        {rows.map((r) => {
          const n = r.amount ? nutrientsOf({ ...r, amount: r.amount }) : {};
          const g = ([["KH", n.carbs], ["Eiweiß", n.protein], ["Fett", n.fat]] as const).filter(([, v]) => v !== undefined).map(([k, v]) => `${k} ${fmt(v!)} g`);
          return (
            <li key={r.id}>
              <Card>
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1"><Field label="Name" value={r.name} onChange={(e) => change(r.id, { name: e.target.value })} /></div>
                  <div className="w-28"><NumField label={r.unit === "portion" ? "Portionen" : "Menge"} suffix={r.unit === "portion" ? "×" : r.unit} className="pr-8" value={r.amount} onValue={(amount) => change(r.id, { amount })} /></div>
                  <button type="button" aria-label={`${r.name} entfernen`} className="-mr-2 grid size-12 shrink-0 place-items-center text-muted-foreground" onClick={() => setRows((old) => old.filter((x) => x.id !== r.id))}><Trash2 className="size-5" strokeWidth={1.5} /></button>
                </div>
                <p className="mt-2 text-sm tabular-nums text-muted-foreground">{[n.kcal === undefined ? "keine Kalorienangabe" : `${fmt(n.kcal)} kcal`, ...g].join(", ")}</p>
              </Card>
            </li>
          );
        })}
      </ul>
      <p className="text-2xl font-semibold tabular-nums">{fmt(total.kcal ?? 0)} <span className="text-base font-normal text-muted-foreground">kcal {note}</span></p>
      <Button className="h-12 text-base" disabled={saving || valid.length !== rows.length} onClick={async () => {
        setSaving(true);
        try {
          await onAdd(valid.map(({ id: _, ...r }) => ({ ...r, name: r.name.trim() || "Eintrag" })));
        } finally {
          setSaving(false);
        }
      }}>Eintragen</Button>
    </>
  );
}
