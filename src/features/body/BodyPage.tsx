import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Confirm } from "@/components/Confirm";
import { Chart, niceTicks } from "@/components/Chart";
import { Card, Choice, Field, Hint, NoticeEmpty, NumField, Page, Section } from "@/components/kit";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { addDays, diffDays, formatDate, isISODate, useToday } from "@/lib/dates";
import { BODY_KEYS, db, type BodyKey, type Measurement } from "@/lib/db";
import { fmt, weightTrend, type WeightPoint } from "@/lib/nutrition";
import { refreshTargets } from "@/lib/goal";

const LABEL: Record<BodyKey, string> = { waist: "Taille", hip: "Hüfte", chest: "Brust", arm: "Oberarm", thigh: "Oberschenkel" };
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n), 1)}`;

function EntryForm({ all, today, onSaved }: { all: Measurement[]; today: string; onSaved: () => void }) {
  const [date, setDate] = useState(today);
  const [form, setForm] = useState<Partial<Measurement>>({});
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const existing = all.find((m) => m.date === date);
  const save = async () => {
    const values = Object.entries(form).filter(([, v]) => v !== undefined) as [string, number][];
    if (!values.length) return setError("Noch kein Wert eingetragen");
    if (form.weight !== undefined && (form.weight < 1 || form.weight > 500)) return setError("Gewicht prüfen");
    if (values.some(([k, v]) => k !== "weight" && (v < 10 || v > 250))) return setError("Maße prüfen, sie werden in cm eingetragen");
    await db.measurements.put({ ...existing, ...Object.fromEntries(values), date });
    if (form.weight !== undefined) await refreshTargets();
    toast("Messung gespeichert");
    onSaved();
  };
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <NumField label="Gewicht" suffix="kg" placeholder={existing?.weight ? fmt(existing.weight, 1) : undefined} value={form.weight} onValue={(weight) => setForm((f) => ({ ...f, weight }))} />
      <Field label="Datum" type="date" max={today} value={date} onChange={(e) => isISODate(e.target.value) && e.target.value <= today && setDate(e.target.value)} />
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 text-left text-sm font-medium text-needle">{open ? "Körpermaße ausblenden" : "Körpermaße hinzufügen"}</button>
      {open && <div className="grid grid-cols-2 gap-3">{BODY_KEYS.map((k) => <NumField key={k} label={LABEL[k]} suffix="cm" value={form[k]} onValue={(v) => setForm((f) => ({ ...f, [k]: v }))} />)}</div>}
      {error && <Hint tone="warn">{error}</Hint>}
      <Button type="submit" className="h-12 text-base">Speichern</Button>
    </form>
  );
}

function WeightChart({ points }: { points: ReturnType<typeof weightTrend> }) {
  const first = points[0].date, span = Math.max(1, diffDays(points[points.length - 1].date, first));
  const u = (p: WeightPoint) => (points.length === 1 ? 0.5 : diffDays(p.date, first) / span);
  const values = points.flatMap((p) => [p.weight, p.trend]);
  const ticks = niceTicks(Math.min(...values) - 0.5, Math.max(...values) + 0.5, 4, [1, 2, 5, 10]);
  return (
    <Chart label="Gewichtsverlauf" ticks={ticks} tickText={(n) => fmt(n, 1)} slots={points.map((p) => ({ x: u(p) }))}
      xLabels={points.length === 1 ? [{ x: 0.5, text: formatDate(first, "d. MMM") }] : [{ x: 0, text: formatDate(first, "d. MMM") }, { x: 1, text: formatDate(points[points.length - 1].date, "d. MMM") }]}
      tip={(i) => <><span className="font-semibold">{fmt(points[i].weight, 1)} kg</span> am {formatDate(points[i].date)}<br /><span className="text-muted-foreground">Trend {fmt(points[i].trend, 1)} kg</span></>}
      table={{ head: ["Datum", "Gewicht", "Trend"], rows: [...points].reverse().map((p) => [formatDate(p.date, "dd.MM.yyyy"), `${fmt(p.weight, 1)} kg`, `${fmt(p.trend, 1)} kg`]) }}>
      {(y, x, active) => (
        <>
          {points.map((p, i) => <circle key={p.date} cx={x(u(p))} cy={y(p.weight)} r={i === active ? 5 : points.length > 40 ? 2 : 3} className="fill-muted-foreground" />)}
          <polyline points={points.map((p) => `${x(u(p))},${y(p.trend)}`).join(" ")} fill="none" className="stroke-needle" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(u(points[points.length - 1]))} cy={y(points[points.length - 1].trend)} r={5} className="fill-needle stroke-card" strokeWidth={2} />
        </>
      )}
    </Chart>
  );
}

export default function BodyPage() {
  const today = useToday();
  const all = useLiveQuery(() => db.measurements.orderBy("date").toArray());
  const [range, setRange] = useState(90);
  const [adding, setAdding] = useState(false);
  if (!all) return null;
  const weights = weightTrend(all.filter((m): m is WeightPoint => m.weight !== undefined));
  const visible = range ? weights.filter((p) => p.date > addDays(today, -range)) : weights;
  const last = weights[weights.length - 1];
  const sizes = BODY_KEYS.map((k) => ({ k, rows: all.filter((m) => m[k] !== undefined) })).filter((s) => s.rows.length);
  return (
    <Page title="Körper" action={<button type="button" aria-label="Neue Messung" onClick={() => setAdding(true)} className="-mr-3 grid size-11 place-items-center rounded-lg"><Plus className="size-6" strokeWidth={1.5} /></button>}>
      <Dialog open={adding} onOpenChange={setAdding}>
        {/* Weit oben, damit die Tastatur das Fenster nicht verdeckt */}
        <DialogContent className="top-[calc(env(safe-area-inset-top)+4rem)] max-h-[calc(100dvh-6rem)] w-[calc(100%-2rem)] max-w-sm translate-y-0 overflow-y-auto glass rounded-2xl p-4 [--glass-fill:0.86] data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2">
          <DialogTitle className="pr-8">Neue Messung</DialogTitle>
          <DialogDescription className="sr-only">Gewicht und auf Wunsch Körpermaße eintragen</DialogDescription>
          <EntryForm all={all} today={today} onSaved={() => setAdding(false)} />
        </DialogContent>
      </Dialog>
      {all.length === 0 && <NoticeEmpty title="Noch keine Messung">Hier stehen später dein Gewicht und deine Körpermaße<br /><Button className="mt-4 h-12" onClick={() => setAdding(true)}>Messung eintragen</Button></NoticeEmpty>}
      {last && (
        <Card>
          <p className="text-5xl font-semibold leading-none">{fmt(last.weight, 1)}<span className="ml-2 text-base font-normal text-muted-foreground">kg am {formatDate(last.date, "d. MMMM")}</span></p>
          {weights.length > 1 && <p className="mt-3 text-sm text-muted-foreground">{signed(last.weight - weights[0].weight)} kg seit {formatDate(weights[0].date)}</p>}
          <div className="mt-4"><Choice hideLabel label="Zeitraum" value={range} onChange={setRange} options={[{ value: 30, label: "30 Tage" }, { value: 90, label: "90 Tage" }, { value: 0, label: "Alles" }]} /></div>
          <div className="mt-4">
            {visible.length ? <><p className="mb-1 flex gap-4 text-sm text-muted-foreground"><span className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-4 bg-needle" />Trend</span><span className="flex items-center gap-2"><span aria-hidden className="size-2 rounded-full bg-muted-foreground" />Messung</span></p>
              <WeightChart key={range} points={visible} /></> : <NoticeEmpty title="Keine Messung in diesem Zeitraum" />}
          </div>
        </Card>
      )}
      {sizes.length > 0 && (
        <Section title="Körpermaße">
          <Card className="py-1">
            <table className="w-full text-sm tabular-nums">
              <thead><tr className="text-right text-muted-foreground"><th className="py-2 text-left font-normal">Maß</th><th className="font-normal">Aktuell</th><th className="font-normal">Seit Beginn</th></tr></thead>
              <tbody>{sizes.map(({ k, rows }) => <tr key={k} className="border-t text-right"><th scope="row" className="py-3 text-left font-medium">{LABEL[k]}</th><td>{fmt(rows[rows.length - 1][k]!, 1)} cm</td><td>{rows.length > 1 ? `${signed(rows[rows.length - 1][k]! - rows[0][k]!)} cm` : "–"}</td></tr>)}</tbody>
            </table>
          </Card>
        </Section>
      )}
      {all.length > 0 && (
        <Section title="Letzte Messungen">
          <ul className="rounded-2xl border bg-card px-4">
            {[...all].reverse().slice(0, 10).map((m) => (
              <li key={m.date} className="flex min-h-14 items-center gap-3 border-b last:border-0">
                <span className="flex-1">{formatDate(m.date)}<span className="block text-sm text-muted-foreground">{[m.weight && `${fmt(m.weight, 1)} kg`, ...BODY_KEYS.map((k) => m[k] && `${LABEL[k]} ${fmt(m[k]!, 1)} cm`)].filter(Boolean).join(", ")}</span></span>
                <Confirm title="Messung löschen?" text={`Vom ${formatDate(m.date)}.`} action="Löschen" run={async () => { await db.measurements.delete(m.date); await refreshTargets(); }}>
                  {(ask) => <button type="button" aria-label={`Messung vom ${formatDate(m.date)} löschen`} className="-mr-3 grid size-11 place-items-center rounded-lg text-muted-foreground" onClick={ask}><Trash2 className="size-4" strokeWidth={1.5} /></button>}
                </Confirm>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}
