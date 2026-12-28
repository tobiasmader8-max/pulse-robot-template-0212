import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Chart, niceTicks } from "@/components/Chart";
import { Card, Choice, Hint, Meter, NoticeEmpty, Page, Section } from "@/components/kit";
import { formatDate, lastDays, useToday } from "@/lib/dates";
import { countsSport, db, useSettings, useTargets, type Entry } from "@/lib/db";
import { fmt, fmtNutrient, metaOf, MICRO_KEYS, nutrientsOf, streak, sum, targetFor } from "@/lib/nutrition";

export default function StatsPage() {
  const today = useToday();
  const [range, setRange] = useState(7);
  const targets = useTargets();
  const settings = useSettings();
  const days = lastDays(today, range);
  const data = useLiveQuery(async () => ({
    entries: await db.entries.where("date").between(days[0], today, true, true).toArray(),
    activities: await db.activities.where("date").between(days[0], today, true, true).toArray(),
    types: new Map((await db.days.where("date").between(days[0], today, true, true).toArray()).map((d) => [d.date, d.type])),
    dates: new Set((await db.entries.orderBy("date").uniqueKeys()) as string[]),
  }), [today, range]);
  if (!data || !targets?.length || !settings) return null;

  const byDay = new Map<string, Entry[]>();
  for (const e of data.entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const rows = days.map((date) => {
    const t = targetFor(targets, date, data.types.get(date))!;
    const sport = countsSport(settings, t.typed) ? data.activities.filter((a) => a.date === date).reduce((a, x) => a + x.kcal, 0) : 0;
    const entries = byDay.get(date);
    return { date, target: t, budget: t.kcal + sport, total: entries && sum(entries.map(nutrientsOf)).total };
  });
  const logged = rows.filter((r) => r.total);
  const n = logged.length;
  const avg = (f: (r: (typeof rows)[number]) => number) => logged.reduce((a, r) => a + f(r), 0) / Math.max(n, 1);
  const kcal = avg((r) => r.total!.kcal ?? 0), budget = avg((r) => r.budget);
  const all = sum(data.entries.map(nutrientsOf));
  const run = streak(data.dates, today);
  const ticks = niceTicks(0, Math.max(...rows.map((r) => Math.max(r.budget, r.total?.kcal ?? 0))) * 1.05);
  const band = 1 / rows.length;

  return (
    <Page title="Auswertung">
      <Choice label="Zeitraum" value={range} onChange={setRange} options={[{ value: 7, label: "7 Tage" }, { value: 30, label: "30 Tage" }]} />
      {n === 0 ? <div className="mt-4"><NoticeEmpty title="Noch nichts auszuwerten">Sobald du im Tagebuch etwas einträgst, erscheint es hier</NoticeEmpty></div> : (
        <>
          <Card className="mt-4">
            <p className="text-5xl font-semibold leading-none">{fmt(kcal)}<span className="ml-2 text-base font-normal text-muted-foreground">kcal am Tag</span></p>
            <p className="mt-3 text-sm text-muted-foreground">Schnitt aus {n} {n === 1 ? "erfassten Tag" : "erfassten Tagen"}, {fmt(Math.abs(kcal - budget))} kcal {kcal > budget ? "über" : "unter"} dem Ziel</p>
            <div className="mt-4">
              <Chart key={range} label="Kalorien pro Tag" ticks={ticks} tickText={(v) => fmt(v)} slots={rows.map((_, i) => ({ x: (i + 0.5) * band }))}
                xLabels={rows.map((r, i) => ({ x: (i + 0.5) * band, text: range === 7 ? formatDate(r.date, "EEEEEE") : formatDate(r.date, "d.M."), i })).filter(({ i }) => range === 7 || i % 7 === 1)}
                tip={(i) => <><span className="font-semibold">{rows[i].total ? `${fmt(rows[i].total!.kcal ?? 0)} kcal` : "Nichts erfasst"}</span> am {formatDate(rows[i].date, "EEEE, d. MMMM")}<br /><span className="text-muted-foreground">Ziel {fmt(rows[i].budget)} kcal</span></>}
                table={{ head: ["Tag", "Gegessen", "Ziel"], rows: [...rows].reverse().map((r) => [formatDate(r.date, "EEEEEE, dd.MM."), r.total ? `${fmt(r.total.kcal ?? 0)} kcal` : "–", `${fmt(r.budget)} kcal`]) }}>
                {(y, x, active) => (
                  <>
                    {rows.map((r, i) => {
                      if (!r.total) return null;
                      const w = Math.min(24, (x(band) - x(0)) * 0.7), cx = x((i + 0.5) * band), top = y(r.total.kcal ?? 0), h = y(0) - top, rad = Math.min(4, w / 2, h);
                      return <path key={r.date} d={`M${cx - w / 2} ${y(0)}V${top + rad}q0 ${-rad} ${rad} ${-rad}h${w - 2 * rad}q${rad} 0 ${rad} ${rad}V${y(0)}z`} className={r.date === today ? "fill-needle" : "fill-muted-foreground"} opacity={active === undefined || active === i ? 1 : 0.6} />;
                    })}
                    <path d={rows.map((r, i) => `${i ? "V" : `M${x(0)} `}${y(r.budget)}H${x((i + 1) * band)}`).join("")} fill="none" className="stroke-foreground" strokeWidth={1.5} strokeDasharray="6 4" />
                  </>
                )}
              </Chart>
              <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground"><span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-sm bg-needle" />Heute</span><span className="flex items-center gap-2"><span aria-hidden className="w-4 border-t-2 border-dashed border-foreground" />Ziel</span></p>
            </div>
          </Card>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Card><p className="text-sm text-muted-foreground">In Folge erfasst</p><p className="mt-1 text-3xl font-semibold">{run} <span className="text-base font-normal">{run === 1 ? "Tag" : "Tage"}</span></p></Card>
            <Card><p className="text-sm text-muted-foreground">Erfasst</p><p className="mt-1 text-3xl font-semibold">{n} <span className="text-base font-normal">von {range} Tagen</span></p></Card>
          </div>
          <Section title="Nährstoffe im Schnitt">
            <Card className="grid gap-3">
              {(["carbs", "protein", "fat"] as const).map((k) => <Meter key={k} label={metaOf(k).label} value={avg((r) => r.total![k] ?? 0)} max={avg((r) => r.target[k])} />)}
              <dl>
                {(["fiber", "sugar", "satFat", "salt"] as const).map((k) => (
                  <div key={k} className="flex flex-wrap justify-between gap-x-2 border-t py-2 text-sm last:pb-0">
                    <dt>{{ fiber: "Ballaststoffe", sugar: "Zucker", satFat: "Gesättigte Fettsäuren", salt: "Salz" }[k]}</dt>
                    <dd className="tabular-nums text-muted-foreground">
                      {fmtNutrient(k, all.total[k] === undefined ? undefined : all.total[k]! / n)}
                      {all.total[k] !== undefined && all.known[k]! < all.count && `, aus ${all.known[k]} von ${all.count} Einträgen`}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
          </Section>
          <Section title="Vitamine und Mineralstoffe">
            <Hint>In Prozent des EU-Tageswerts</Hint>
            <Card className="mt-3 grid gap-3">
              {MICRO_KEYS.filter((k) => all.total[k] !== undefined).map((k) => {
                const v = all.total[k]! / n;
                return <Meter key={k} label={metaOf(k).label} value={v} max={metaOf(k).ref} detail={`${fmt((v / metaOf(k).ref) * 100)} %, aus ${all.known[k]} von ${all.count} Einträgen`} />;
              })}
              {MICRO_KEYS.some((k) => all.total[k] === undefined) && <p className="text-sm text-muted-foreground">Keine Angabe: {MICRO_KEYS.filter((k) => all.total[k] === undefined).map((k) => metaOf(k).label).join(", ")}</p>}
            </Card>
          </Section>
        </>
      )}
    </Page>
  );
}
