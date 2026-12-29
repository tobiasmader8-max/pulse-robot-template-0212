import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Chart, niceTicks } from "@/components/Chart";
import { Card, Choice, NoticeEmpty, Page, Section } from "@/components/kit";
import { formatDate, lastDays, useToday } from "@/lib/dates";
import { db, useSettings, useTargets, type Entry } from "@/lib/db";
import { HabitCalendar } from "./HabitCalendar";
import { dayGoal } from "@/lib/goal";
import { DAY_LABEL, DAY_TYPES, fmt, nutrientsOf, streak, sum } from "@/lib/nutrition";

const MACROS = [["carbs", "Kohlenhydrate"], ["protein", "Eiweiß"], ["fat", "Fett"]] as const;

export default function StatsPage() {
  const today = useToday();
  const [range, setRange] = useState(7);
  const targets = useTargets();
  const settings = useSettings();
  const days = lastDays(today, range);
  const data = useLiveQuery(async () => ({
    entries: await db.entries.where("date").between(days[0], today, true, true).toArray(),
    activities: await db.activities.where("date").between(days[0], today, true, true).toArray(),
    days: new Map((await db.days.where("date").between(days[0], today, true, true).toArray()).map((d) => [d.date, d])),
    dates: new Set((await db.entries.orderBy("date").uniqueKeys()) as string[]),
  }), [today, range]);
  if (!data || !targets?.length || !settings) return null;

  const byDay = new Map<string, Entry[]>();
  for (const e of data.entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const rows = days.map((date) => {
    const goal = dayGoal(targets, date, data.days.get(date)?.type, data.activities.filter((a) => a.date === date), settings)!;
    const entries = byDay.get(date);
    const all = entries && sum(entries.map(nutrientsOf));
    return { date, budget: goal.budget, target: goal.target, type: goal.base.typed ? (goal.picked ? goal.type : "none") : undefined, partly: !!data.days.get(date)?.incomplete, total: all?.total, known: all?.known, count: all?.count ?? 0 };
  });
  // Der heutige Tag ist noch nicht zu Ende und würde den Schnitt drücken.
  const complete = rows.filter((r) => r.total && !r.partly), logged = complete.filter((r) => r.date !== today), partly = rows.filter((r) => r.total && r.partly).length;
  const n = logged.length;
  const avg = (f: (r: (typeof rows)[number]) => number) => logged.reduce((a, r) => a + f(r), 0) / Math.max(n, 1);
  const kcal = avg((r) => r.total!.kcal ?? 0), budget = avg((r) => r.budget);
  const macros = MACROS.map(([k, label]) => {
    const known = logged.filter((r) => r.total![k] !== undefined);
    return { k, label, value: known.length ? known.reduce((a, r) => a + r.total![k]!, 0) / known.length : undefined, goal: avg((r) => r.target[k]) };
  });
  const gaps = logged.reduce((a, r) => a + r.count - Math.min(...(["kcal", "carbs", "protein", "fat"] as const).map((k) => r.known?.[k] ?? 0)), 0);
  const types = ([...DAY_TYPES, "fit", "none"] as const).map((t) => {
    const list = logged.filter((r) => r.type === t), mean = (f: (r: (typeof rows)[number]) => number) => list.reduce((a, r) => a + f(r), 0) / list.length;
    return { t, label: t === "fit" ? "Aus FIT-Datei" : t === "none" ? "Nicht gewählt" : DAY_LABEL[t], n: list.length, kcal: mean((r) => r.total!.kcal ?? 0), goal: mean((r) => r.budget) };
  }).filter((x) => x.n);
  const run = streak(data.dates, today);
  const ticks = niceTicks(0, Math.max(...rows.map((r) => Math.max(r.budget, r.total?.kcal ?? 0))) * 1.05);
  const band = 1 / rows.length;

  return (
    <Page title="Auswertung" action={<Choice hideLabel label="Zeitraum" value={range} onChange={setRange} options={[{ value: 7, label: "7 Tage" }, { value: 30, label: "30 Tage" }]} />}>
      {n + partly === 0 ? <div className="mt-2"><NoticeEmpty title="Noch nichts auszuwerten">Sobald du im Tagebuch etwas einträgst, erscheint es hier</NoticeEmpty></div> : (
        <>
          <Card className="mt-2">
            <p className="text-5xl font-semibold leading-none">{n ? fmt(kcal) : "–"}<span className="ml-2 text-base font-normal text-muted-foreground">kcal am Tag</span></p>
            <p className="mt-3 text-balance text-sm text-muted-foreground">{n ? `Schnitt aus ${n} ${n === 1 ? "erfasstem Tag" : "erfassten Tagen"} ohne heute, ${fmt(Math.abs(kcal - budget))} kcal ${kcal > budget ? "über" : "unter"} dem Ziel` : "Noch kein abgeschlossener Tag, heute zählt ab morgen mit"}{partly > 0 && `, ${partly} ${partly === 1 ? "unvollständiger" : "unvollständige"} nicht mitgezählt`}</p>
            <div className="mt-4">
              <p className="mb-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground"><span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-sm bg-needle" />Heute</span><span className="flex items-center gap-2"><span aria-hidden className="w-4 border-t-2 border-dashed border-foreground" />Ziel</span>{partly > 0 && <span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-sm border border-dashed border-muted-foreground" />Unvollständig</span>}</p>
              <Chart key={range} label="Kalorien pro Tag" ticks={ticks} tickText={(v) => fmt(v)} slots={rows.map((_, i) => ({ x: (i + 0.5) * band }))}
                xLabels={rows.map((r, i) => ({ x: (i + 0.5) * band, text: range === 7 ? formatDate(r.date, "EEEEEE") : formatDate(r.date, "d.M."), i })).filter(({ i }) => range === 7 || i % 7 === 1)}
                tip={(i) => <><span className="font-semibold">{rows[i].total ? `${fmt(rows[i].total!.kcal ?? 0)} kcal` : "Nichts erfasst"}</span> am {formatDate(rows[i].date, "EEEE, d. MMMM")}<br /><span className="text-muted-foreground">Ziel {fmt(rows[i].budget)} kcal{rows[i].total && rows[i].partly && ", nicht alles eingetragen"}</span></>}
                table={{ head: ["Tag", "Gegessen", "Ziel"], rows: [...rows].reverse().map((r) => [formatDate(r.date, "EEEEEE, dd.MM."), r.total ? `${fmt(r.total.kcal ?? 0)} kcal${r.partly ? " (unvollständig)" : ""}` : "–", `${fmt(r.budget)} kcal`]) }}>
                {(y, x, active) => (
                  <>
                    {rows.map((r, i) => {
                      if (!r.total) return null;
                      const w = Math.min(24, (x(band) - x(0)) * 0.7), cx = x((i + 0.5) * band), top = y(r.total.kcal ?? 0), h = y(0) - top, rad = Math.min(4, w / 2, h);
                      return <path key={r.date} d={`M${cx - w / 2} ${y(0)}V${top + rad}q0 ${-rad} ${rad} ${-rad}h${w - 2 * rad}q${rad} 0 ${rad} ${rad}V${y(0)}z`} className={r.partly ? "fill-none stroke-muted-foreground" : r.date === today ? "fill-needle" : "fill-muted-foreground"} strokeDasharray={r.partly ? "3 3" : undefined} opacity={active === undefined || active === i ? 1 : 0.6} />;
                    })}
                    <path d={rows.map((r, i) => `${i ? "V" : `M${x(0)} `}${y(r.budget)}H${x((i + 1) * band)}`).join("")} fill="none" className="stroke-foreground" strokeWidth={1.5} strokeDasharray="6 4" />
                  </>
                )}
              </Chart>
            </div>
          </Card>
          {n > 0 && (
            <Card className="mt-3 py-1">
              <table className="w-full text-sm tabular-nums">
                <caption className="sr-only">Nährwerte im Schnitt pro Tag</caption>
                <thead><tr className="text-right text-muted-foreground"><th className="py-2 text-left font-normal">Am Tag</th><th className="font-normal">Schnitt</th><th className="font-normal">Ziel</th></tr></thead>
                <tbody>{macros.map((m) => <tr key={m.k} className="border-t text-right"><th scope="row" className="py-3 text-left font-medium">{m.label}</th><td className="font-medium">{m.value === undefined ? "keine Angabe" : `${fmt(m.value)} g`}</td><td className="text-muted-foreground">{fmt(m.goal)} g</td></tr>)}</tbody>
              </table>
              {gaps > 0 && <p className="border-t py-3 text-sm text-muted-foreground">{gaps === 1 ? "Bei einem Eintrag" : `Bei ${gaps} Einträgen`} fehlen Angaben, der Schnitt ist dort zu niedrig</p>}
            </Card>
          )}
          {types.length > 0 && (
            <Card className="mt-3 py-1">
              <table className="w-full text-sm tabular-nums">
                <caption className="sr-only">Kalorien im Schnitt je Tagesart</caption>
                <thead><tr className="text-right text-muted-foreground"><th className="py-2 text-left font-normal">Tagesart</th><th className="px-2 font-normal">Tage</th><th className="px-2 font-normal">kcal</th><th className="font-normal">Ziel</th></tr></thead>
                <tbody>{types.map((x) => <tr key={x.t} className="border-t text-right"><th scope="row" className="py-3 text-left font-medium">{x.label}</th><td className="px-2">{x.n}</td><td className="px-2 font-medium">{fmt(x.kcal)}</td><td className="text-muted-foreground">{fmt(x.goal)}</td></tr>)}</tbody>
              </table>
            </Card>
          )}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Card><p className="text-sm text-muted-foreground">In Folge erfasst</p><p className="mt-1 text-3xl font-semibold">{run} <span className="text-base font-normal">{run === 1 ? "Tag" : "Tage"}</span></p></Card>
            <Card><p className="text-sm text-muted-foreground">Erfasste Tage</p><p className="mt-1 text-3xl font-semibold">{complete.length} <span className="whitespace-nowrap text-base font-normal">von {range}</span></p></Card>
          </div>
        </>
      )}
      {data.dates.size > 0 && <Section title="Auffällige Tage"><HabitCalendar today={today} /></Section>}
    </Page>
  );
}
