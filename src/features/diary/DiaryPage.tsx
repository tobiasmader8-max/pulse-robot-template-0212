import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, ChevronLeft, ChevronRight, Copy, Dumbbell, Pencil, Plus, Settings as Cog, Trash2 } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Card, Meter, Page, Section, Select, TextButton } from "@/components/kit";
import { RowItem, RowLabel, RowLine, SwipeRow } from "@/components/SwipeRow";
import { Tween } from "@/components/Tween";
import { Switch } from "@/components/ui/switch";
import { NutritionTable } from "@/components/NutritionTable";
import { addDays, formatDate, isISODate, relativeDay, useToday } from "@/lib/dates";
import { addEntries, db, MEAL_LABEL, MEALS, newId, setDay, useSettings, useTargets, type Entry, type Item, type Meal } from "@/lib/db";
import { dayGoal } from "@/lib/goal";
import { DAY_LABEL, DAY_TYPES, fmt, nutrientsOf, sum, type DayType } from "@/lib/nutrition";
import { DayScale } from "./DayScale";

export const amountText = (e: Item) =>
  e.unit === "quick" ? "Schnelleintrag" : e.unit === "portion" ? `${fmt(e.amount, 2)} ${e.amount === 1 ? "Portion" : "Portionen"}` : `${fmt(e.amount, 1)} ${e.unit}`;
const toItem = ({ name, brand, unit, foodId, recipeId, amount, base, baseAmount, alcohol }: Entry): Item => ({ name, brand, unit, foodId, recipeId, amount, base, baseAmount, ...(alcohol !== undefined && { alcohol }) });

export function removeEntry(e: Entry) {
  void db.entries.delete(e.id);
  toast(`${e.name} gelöscht`, { action: { label: "Rückgängig", onClick: () => void db.entries.put(e) } });
}

export function DiaryPage() {
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const raw = params.get("date");
  const date = isISODate(raw) ? raw : today;
  const settings = useSettings();
  const targets = useTargets();
  const data = useLiveQuery(async () => ({
    date,
    entries: await db.entries.where("date").equals(date).sortBy("createdAt"),
    before: await db.entries.where("date").equals(addDays(date, -1)).sortBy("createdAt"),
    activities: await db.activities.where("date").equals(date).sortBy("createdAt"),
    day: await db.days.get(date),
  }), [date]);
  const day = useMemo(() => {
    const entries = data?.entries ?? [];
    const byMeal = Object.fromEntries(MEALS.map((m) => [m, entries.filter((e) => e.meal === m)])) as Record<Meal, Entry[]>;
    const kcal = Object.fromEntries(MEALS.map((m) => [m, sum(byMeal[m].map(nutrientsOf)).total.kcal ?? 0])) as Record<Meal, number>;
    return { byMeal, kcal, total: sum(entries.map(nutrientsOf)) };
  }, [data]);
  const goal = data && settings && targets && dayGoal(targets, date, data.day?.type, data.activities, settings);
  if (!data || !settings || !goal) return null;
  const { target, budget, sport } = goal;

  const setDate = (d: string) => setParams(d === today ? {} : { date: d }, { replace: true });
  const burned = data.activities.reduce((a, x) => a + x.kcal, 0);
  const eaten = day.total.total.kcal ?? 0;
  const left = budget - eaten;
  const unknownKcal = day.total.count - (day.total.known.kcal ?? 0);

  const saveMeal = async (m: Meal) => {
    const id = newId();
    await db.recipes.add({ id, kind: "meal", name: `${MEAL_LABEL[m]} vom ${formatDate(date, "d. MMM")}`, portions: 1, items: day.byMeal[m].map(toItem), updatedAt: Date.now() });
    navigate(`/recipes/${id}/edit`);
  };
  const copy = async (m: Meal) => {
    const ids = await addEntries(data.before.filter((e) => e.meal === m).map(toItem), date, m);
    toast(`${MEAL_LABEL[m]} kopiert`, { action: { label: "Rückgängig", onClick: () => void db.entries.bulkDelete(ids) } });
  };

  /** Noch einmal eintragen, von einem anderen Tag aus auf heute. */
  const repeat = async (e: Entry) => {
    const ids = await addEntries([toItem(e)], today, e.meal);
    toast(date === today ? `${e.name} noch einmal eingetragen` : `${e.name} auf heute kopiert`, { action: { label: "Rückgängig", onClick: () => void db.entries.bulkDelete(ids) } });
  };
  const move = (e: Entry, meal: Meal) => {
    void db.entries.update(e.id, { meal });
    toast(`${e.name} verschoben: ${MEAL_LABEL[meal]}`, { action: { label: "Rückgängig", onClick: () => void db.entries.update(e.id, { meal: e.meal }) } });
  };

  return (
    <Page bar={
      <div className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center">
        <div className="col-start-2 flex items-center">
          <button type="button" aria-label="Vorheriger Tag" onClick={() => setDate(addDays(date, -1))} className="grid size-11 place-items-center rounded-lg"><ChevronLeft className="size-5" strokeWidth={1.5} /></button>
          <label className="relative block min-w-32 rounded-lg px-1 text-center focus-within:ring-2 focus-within:ring-ring">
            <h1 className="text-lg font-semibold leading-6">{relativeDay(date, today)}</h1>
            <span className="block text-sm leading-5 text-muted-foreground">{formatDate(date)}</span>
            <input type="date" aria-label="Datum wählen" value={date} onChange={(e) => isISODate(e.target.value) && setDate(e.target.value)} className="absolute inset-0 h-full w-full opacity-0" />
          </label>
          <button type="button" aria-label="Nächster Tag" onClick={() => setDate(addDays(date, 1))} className="grid size-11 place-items-center rounded-lg"><ChevronRight className="size-5" strokeWidth={1.5} /></button>
        </div>
        <Link to="/settings" aria-label="Einstellungen" className="-mr-3 grid size-11 place-items-center justify-self-end rounded-lg"><Cog className="size-5" strokeWidth={1.5} /></Link>
      </div>}>
      <div className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {target.typed && <div className="col-start-2 min-w-0"><Select<DayType | "fit"> inline label="Tagesart" value={goal.type} onChange={(type) => void setDay(date, { type })} options={[...DAY_TYPES.map((t) => ({ value: t, label: DAY_LABEL[t] })), ...(goal.hasFit ? [{ value: "fit" as const, label: "Aus FIT-Datei" }] : [])]} /></div>}
        {date !== today && <TextButton className="mx-0 -mr-2 col-start-3 justify-self-end whitespace-nowrap" onClick={() => setDate(today)}>Zu heute</TextButton>}
      </div>
      <Card className="mt-3">
        <Tween id={`kcal ${date}`} values={[left, ...MEALS.map((m) => day.kcal[m])]}>
          {([rest, ...kcal]) => (
            <>
              <p className="text-5xl font-semibold leading-none">{fmt(Math.abs(rest))}<span className="ml-2 text-base font-normal text-muted-foreground">kcal {rest >= 0 ? "übrig" : "drüber"}</span></p>
              <DayScale meals={Object.fromEntries(MEALS.map((m, i) => [m, kcal[i]])) as Record<Meal, number>} budget={budget} />
            </>
          )}
        </Tween>
        <Link to={`/settings?tag=${goal.type}`} className="flex min-h-11 items-center rounded-lg text-sm tabular-nums text-muted-foreground">
          {fmt(eaten)} gegessen, Ziel {fmt(target.kcal)}{sport > 0 && ` + ${fmt(sport)} Sport`}
        <ChevronRight aria-hidden className="ml-1 size-4" strokeWidth={1.5} />
        </Link>
        {goal.training > 0 && <p className="mb-2 text-sm tabular-nums text-muted-foreground">{goal.base.typed ? "Pausetag" : "Ziel"} {fmt(goal.base.kcal)} + Training {fmt(goal.training)}</p>}
        {unknownKcal > 0 && <p className="mt-1 text-sm">{unknownKcal === 1 ? "Ein Eintrag hat" : `${unknownKcal} Einträge haben`} keine Kalorienangabe und {unknownKcal === 1 ? "fehlt" : "fehlen"} in der Summe</p>}
        <Tween id={`macros ${date}`} values={[day.total.total.carbs ?? 0, day.total.total.protein ?? 0, day.total.total.fat ?? 0]}>
          {([carbs, protein, fat]) => (
            <div className="mt-2 grid gap-3">
              <Meter label="Kohlenhydrate" value={carbs} max={target.carbs} />
              <Meter label="Eiweiß" value={protein} max={target.protein} />
              <Meter label="Fett" value={fat} max={target.fat} />
            </div>
          )}
        </Tween>
        <label className="mt-4 flex min-h-11 items-center justify-between gap-4 border-t pt-3 text-sm"><span>Nicht alles eingetragen<span className="block text-muted-foreground">Der Tag zählt dann nicht im Schnitt</span></span>
          <Switch checked={!!data.day?.incomplete} onCheckedChange={(on) => void setDay(date, { incomplete: on || undefined })} /></label>
      </Card>

      {MEALS.map((m) => (
        <Card key={m} className="mt-3 py-2">
          <div className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: `var(--${m})` }} />
            <h2 className="flex-1 font-semibold">{MEAL_LABEL[m]}</h2>
            {day.byMeal[m].length > 0 && <span className="text-sm tabular-nums text-muted-foreground">{fmt(day.kcal[m])} kcal</span>}
            <Link to={`/add?meal=${m}&date=${date}`} aria-label={`Zu ${MEAL_LABEL[m]} hinzufügen`} className="-mr-2 grid size-11 place-items-center rounded-lg"><Plus className="size-5" strokeWidth={1.5} /></Link>
          </div>
          {day.byMeal[m].length > 0 && (
            <ul className="border-t">
              {day.byMeal[m].map((e) => (
                <SwipeRow key={e.id} onCopy={() => void repeat(e)} onDelete={() => removeEntry(e)} menu={
                  <>
                    <RowItem onSelect={() => navigate(`/entry/${e.id}`, { state: { under: location } })}><Pencil strokeWidth={1.5} />Menge ändern</RowItem>
                    <RowItem onSelect={() => void repeat(e)}><Copy strokeWidth={1.5} />{date === today ? "Noch einmal eintragen" : "Auf heute kopieren"}</RowItem>
                    <RowLine />
                    <RowLabel>Verschieben nach</RowLabel>
                    {MEALS.filter((x) => x !== m).map((x) => <RowItem key={x} onSelect={() => move(e, x)}><ArrowRight strokeWidth={1.5} />{MEAL_LABEL[x]}</RowItem>)}
                    <RowLine />
                    <RowItem className="text-destructive" onSelect={() => removeEntry(e)}><Trash2 strokeWidth={1.5} />Löschen</RowItem>
                  </>}>
                  <Link to={`/entry/${e.id}`} state={{ under: location }} draggable={false} className="flex min-h-14 items-center gap-3 rounded-lg py-2">
                    <span className="min-w-0 flex-1"><span className="block truncate">{e.name}</span><span className="block truncate text-sm text-muted-foreground">{amountText(e)}{e.brand && `, ${e.brand}`}</span></span>
                    <span className="tabular-nums">{e.base.kcal === undefined ? "–" : fmt(nutrientsOf(e).kcal!)}</span>
                  </Link>
                </SwipeRow>
              ))}
            </ul>
          )}
          {day.byMeal[m].length > 1 && <TextButton onClick={() => saveMeal(m)}>Als Mahlzeit speichern</TextButton>}
          {day.byMeal[m].length === 0 && data.before.some((e) => e.meal === m) && <TextButton onClick={() => copy(m)}>Vom Vortag kopieren</TextButton>}
        </Card>
      ))}

      <Card className="mt-3 py-2">
        <div className="flex items-center gap-2">
          <Dumbbell aria-hidden className="size-4 text-muted-foreground" strokeWidth={1.5} />
          <h2 className="flex-1 font-semibold">Sport</h2>
          {burned > 0 && <span className="text-sm tabular-nums text-muted-foreground">{fmt(burned)} kcal</span>}
          <Link to={`/activity?date=${date}`} aria-label="Sport hinzufügen" className="-mr-2 grid size-11 place-items-center rounded-lg"><Plus className="size-5" strokeWidth={1.5} /></Link>
        </div>
        {data.activities.length > 0 && (
          <ul className="border-t">
            {data.activities.map((a) => (
              <li key={a.id} className="flex min-h-14 items-center gap-3 border-b last:border-0">
                <span className="min-w-0 flex-1"><span className="block truncate">{a.name}</span>{a.minutes !== undefined && <span className="text-sm text-muted-foreground">{fmt(a.minutes)} Minuten</span>}</span>
                <span className="tabular-nums">{fmt(a.kcal)}</span>
                <button type="button" aria-label={`${a.name} löschen`} className="-mr-2 grid size-11 place-items-center rounded-lg text-muted-foreground"
                  onClick={() => { void db.activities.delete(a.id); toast(`${a.name} gelöscht`, { action: { label: "Rückgängig", onClick: () => void db.activities.put(a) } }); }}>
                  <Trash2 className="size-4" strokeWidth={1.5} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {day.total.count > 0 && <Section title="Der ganze Tag"><NutritionTable base={day.total.total} baseLabel="Summe" /></Section>}
    </Page>
  );
}
