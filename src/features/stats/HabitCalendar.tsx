import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, Hint } from "@/components/kit";
import { addDays, diffDays, formatDate, type ISODate } from "@/lib/dates";
import { db } from "@/lib/db";
import { findHabits, HABIT_LABEL, HABITS, MIN_DAYS, WINDOW, type Habit, type Hit } from "@/lib/habits";
import { fmt } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

const color = (h: Habit) => `var(--habit-${h})`;
/** Ein Kreis, gleichmäßig auf alle Auffälligkeiten des Tages geteilt. */
const pie = (hits: Hit[]) =>
  `conic-gradient(${hits.map((h, i) => `${color(h.habit)} ${(i / hits.length) * 100}% ${((i + 1) / hits.length) * 100}%`).join(", ")})`;
const detail = (h: Hit) => (h.names ? h.names.join(", ") : `${fmt(h.value!, h.habit === "salt" ? 1 : 0)} g, sonst ${fmt(h.usual!, h.habit === "salt" ? 1 : 0)} g`);

export function HabitCalendar({ today }: { today: ISODate }) {
  const [month, setMonth] = useState(`${today.slice(0, 7)}-01`);
  const [picked, setPicked] = useState<ISODate>();
  const next = `${addDays(month, 31).slice(0, 7)}-01`;
  const data = useLiveQuery(async () => {
    const start = addDays(month, -WINDOW);
    const entries = await db.entries.where("date").between(start, next, true, false).toArray();
    const incomplete = new Set((await db.days.where("date").between(start, next, true, false).toArray()).filter((d) => d.incomplete).map((d) => d.date));
    const logged = new Set(entries.map((e) => e.date));
    return { incomplete, logged, hits: findHabits(entries, incomplete, month), first: (await db.entries.orderBy("date").first())?.date, enough: [...logged].filter((d) => !incomplete.has(d)).length > MIN_DAYS };
  }, [month, next]);
  if (!data) return null;

  const days = Array.from({ length: diffDays(next, month) }, (_, i) => addDays(month, i));
  const lead = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7;
  const go = (d: ISODate) => { setMonth(`${d.slice(0, 7)}-01`); setPicked(undefined); };
  const hits = picked ? (data.hits.get(picked) ?? []) : [];
  const arrow = "grid size-11 place-items-center rounded-lg disabled:opacity-30";
  return (
    <Card>
      <div className="-mx-2 flex items-center justify-between">
        <button type="button" aria-label="Vorheriger Monat" disabled={!data.first || data.first >= month} onClick={() => go(addDays(month, -1))} className={arrow}><ChevronLeft className="size-5" strokeWidth={1.5} /></button>
        <p aria-live="polite" className="text-sm font-medium">{formatDate(month, "MMMM yyyy")}</p>
        <button type="button" aria-label="Nächster Monat" disabled={next > today} onClick={() => go(next)} className={arrow}><ChevronRight className="size-5" strokeWidth={1.5} /></button>
      </div>
      <div className="-mx-2 grid grid-cols-7 text-center text-sm tabular-nums">
        {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => <span key={d} aria-hidden className="py-1 text-xs text-muted-foreground">{d}</span>)}
        {days.map((d, i) => {
          const found = data.hits.get(d), logged = data.logged.has(d), partly = data.incomplete.has(d);
          return (
            <button key={d} type="button" disabled={d > today} aria-pressed={picked === d} onClick={() => setPicked(picked === d ? undefined : d)} style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
              aria-label={[formatDate(d, "d. MMMM"), ...(found?.map((h) => HABIT_LABEL[h.habit]) ?? [logged ? "nichts Auffälliges" : "nichts erfasst"]), ...(partly ? ["nicht vollständig"] : [])].join(", ")}
              className="grid min-h-11 place-items-center rounded-lg">
              <span style={found && { background: pie(found) }} className={cn("grid size-9 place-items-center rounded-full",
                found ? "font-semibold text-habit-ink" : logged ? "" : "text-muted-foreground", d === today && "font-semibold underline underline-offset-4",
                partly && !found && "border border-dashed border-input", picked === d && "ring-2 ring-foreground ring-offset-2 ring-offset-card")}>{i + 1}</span>
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        {picked && (
          <div className="mt-3 border-t pt-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium">{formatDate(picked, "EEEE, d. MMMM")}</p>
              <Link to={picked === today ? "/" : `/?date=${picked}`} className="-my-2 inline-flex min-h-11 items-center font-medium text-needle">Zum Tag</Link>
            </div>
            {hits.map((h) => <p key={h.habit} className="mt-1 flex items-baseline gap-2"><span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: color(h.habit) }} /><span>{HABIT_LABEL[h.habit]}<span className="text-muted-foreground">: {detail(h)}</span></span></p>)}
            {!hits.length && <p className="text-muted-foreground">{data.logged.has(picked) ? "Nichts Auffälliges" : "Nichts erfasst"}</p>}
            {data.incomplete.has(picked) && <p className="mt-1 text-muted-foreground">Nicht alles eingetragen</p>}
          </div>
        )}
      </div>

      <ul className="mt-3 grid gap-2 border-t pt-3 text-sm">
        {HABITS.map((h) => {
          const n = [...data.hits.values()].filter((list) => list.some((x) => x.habit === h)).length;
          return <li key={h} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full" style={{ background: color(h) }} /><span className="flex-1">{HABIT_LABEL[h]}</span><span className="tabular-nums text-muted-foreground">{n} {n === 1 ? "Tag" : "Tage"}</span></li>;
        })}
      </ul>
      <div className="mt-3"><Hint>{data.enough ? "Viel heißt: mindestens anderthalbmal so viel wie sonst in den vier Wochen davor" : `Zucker, Salz und Fett werden ab ${MIN_DAYS} erfassten Tagen mit deinen üblichen Mengen verglichen`}</Hint></div>
    </Card>
  );
}
