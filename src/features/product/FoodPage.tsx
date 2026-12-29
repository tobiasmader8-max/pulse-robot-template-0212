import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Star } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Card, Choice, Field, Fold, Hint, NoticeEmpty, NumField, Page, Section, Select, TextButton, Total } from "@/components/kit";
import { useSheet } from "@/components/sheet";
import { NutritionTable } from "@/components/NutritionTable";
import { Button } from "@/components/ui/button";
import { MealChoice, useSlot } from "@/features/add/AddPage";
import { logItems } from "@/features/add/log";
import { removeEntry } from "@/features/diary/DiaryPage";
import { formatDate, isISODate, relativeDay, useToday } from "@/lib/dates";
import { db, foodItem, SOURCE_LABEL, type Entry, type Food } from "@/lib/db";
import { notSaved, undoable } from "@/lib/notify";
import { fmt, nutrientsOf, type NutrientKey, type Nutrients } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

const MAX = 10_000;
export const validAmount = (n: number | undefined): n is number => n !== undefined && n > 0 && n <= MAX;

/** Menge in g/ml oder als Vielfaches einer Portion. value ist immer in der Grundeinheit. */
function AmountInput({ basis, servings, value, onValue }: { basis: string; servings: Food["servings"]; value: number | undefined; onValue: (n?: number) => void }) {
  const [unit, setUnit] = useState(0);
  const size = unit === 0 ? 1 : servings[unit - 1].amount;
  const pick = (u: number) => { setUnit(u); onValue(u === 0 ? value : servings[u - 1].amount); };
  const units = [{ value: 0, label: basis === "ml" ? "Milliliter" : "Gramm", hint: undefined as string | undefined }, ...servings.slice(0, 3).map((s, i) => ({ value: i + 1, label: s.label, hint: `${fmt(s.amount, 1)} ${basis}` }))];
  // Nebeneinander nur, was in eine Zeile passt. Lange Portionsnamen stehen im Menü.
  const short = units.map((u) => u.label).join("").length + units.length * 4 <= 34;
  return (
    <div className="grid gap-3">
      {servings.length > 0 && (short ? <Choice label="Einheit" value={unit} onChange={pick} options={units} />
        : <Select label="Einheit" value={String(unit)} onChange={(u) => pick(Number(u))} options={units.map((u) => ({ value: String(u.value), label: u.hint ? `${u.label}, ${u.hint}` : u.label }))} />)}
      <NumField key={unit} label="Menge" suffix={unit === 0 ? basis : "×"} value={value === undefined ? undefined : value / size} max={Math.floor(MAX / size)}
        onValue={(n) => onValue(n === undefined ? undefined : n * size)} />
    </div>
  );
}

export function FoodPage() {
  const { id = "" } = useParams();
  const food = useLiveQuery(async () => (await db.foods.get(id)) ?? null, [id]);
  if (food === undefined) return null;
  if (food === null) return <Page title="Nicht gefunden" back="/"><NoticeEmpty title="Dieses Lebensmittel gibt es hier nicht mehr" /></Page>;
  return <FoodView key={food.id} food={food} />;
}

function FoodView({ food }: { food: Food }) {
  const slot = useSlot();
  const sheet = useSheet();
  const { search, state } = useLocation();
  const [amount, setAmount] = useState<number | undefined>(food.lastAmount ?? food.servings[0]?.amount ?? 100);
  const [saving, setSaving] = useState(false);
  const ok = validAmount(amount);
  const add = async () => {
    if (!ok || saving) return;
    setSaving(true);
    // Schließen statt weitergehen: Zurück öffnet das erledigte Fenster dann nicht noch einmal.
    if (await logItems([foodItem(food, amount)], slot)) sheet?.close();
    else setSaving(false);
  };
  return (
    <Page title={food.name} subtitle={food.brand} back={`/add?${slot.query}`} action={
      <button type="button" aria-label="Favorit" aria-pressed={food.favorite === 1} onClick={() => void db.foods.update(food.id, { favorite: food.favorite ? 0 : 1 })} className="grid size-11 place-items-center rounded-lg">
        <Star className={cn("size-5", food.favorite && "fill-needle text-needle")} strokeWidth={1.5} />
      </button>}>
      <Card className="grid gap-4">
        <div className="flex items-start justify-between gap-3">
        <Total kcal={ok && food.per100.kcal !== undefined ? (food.per100.kcal * amount) / 100 : undefined} detail={ok ? `in ${fmt(amount, 1)} ${food.basis}` : ""} />
        {food.image && <img src={food.image} alt="" referrerPolicy="no-referrer" className="h-16 max-w-20 rounded-lg bg-white object-contain" onError={(e) => { e.currentTarget.hidden = true; }} />}
        </div>
        {food.per100.kcal === undefined && <Hint tone="warn">Keine Kalorien in der Datenbank. Unten nachtragen, sonst zählt der Eintrag nicht mit.</Hint>}
        <AmountInput basis={food.basis} servings={food.servings} value={amount} onValue={setAmount} />
        <MealChoice value={slot.meal} onChange={slot.setMeal} />
        <Button className="h-12 text-base" disabled={!ok || saving} onClick={add}>{slot.date === slot.today ? "Eintragen" : `Eintragen: ${relativeDay(slot.date, slot.today)}`}</Button>
      </Card>
      <Section title="Nährwerte">
        <NutritionTable base={food.per100} baseLabel={`je 100 ${food.basis}`} factor={ok ? amount / 100 : undefined} amountLabel={ok ? `${fmt(amount, 1)} ${food.basis}` : undefined} />
        <p className="mt-3 text-sm text-muted-foreground">Quelle: {food.source === "off" ? <a className="-my-3 inline-block py-3 underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://world.openfoodfacts.org/product/${food.barcode}`}>Open Food Facts</a> : SOURCE_LABEL[food.source]}</p>
      </Section>
      <Link to={`/own/${encodeURIComponent(food.id)}${search}`} replace state={state} className="inline-flex min-h-11 items-center text-sm font-medium text-needle">{food.source === "own" ? "Bearbeiten" : "Werte stimmen nicht? Korrigieren"}</Link>
    </Page>
  );
}

export function EntryPage() {
  const { id = "" } = useParams();
  const data = useLiveQuery(async () => {
    const entry = await db.entries.get(id);
    return entry ? { entry, food: entry.foodId ? await db.foods.get(entry.foodId) : undefined } : null;
  }, [id]);
  // Nach dem Löschen bleibt der Eintrag stehen, bis das Fenster zu ist.
  const last = useRef(data);
  if (data) last.current = data;
  const shown = data ?? last.current;
  if (shown) return <EntryView key={id} {...shown} />;
  if (data === undefined) return null;
  return <Page title="Nicht gefunden" back="/"><NoticeEmpty title="Diesen Eintrag gibt es nicht mehr" /></Page>;
}

const EDITABLE: [NutrientKey, string, string][] = [["kcal", "Energie", "kcal"], ["carbs", "Kohlenhydrate", "g"], ["protein", "Eiweiß", "g"], ["fat", "Fett", "g"]];

function EntryView({ entry, food }: { entry: Entry; food?: Food }) {
  const sheet = useSheet();
  const today = useToday();
  const [amount, setAmount] = useState<number | undefined>(entry.amount);
  const [meal, setMeal] = useState(entry.meal);
  const [date, setDate] = useState(entry.date);
  const [base, setBase] = useState<Nutrients>(entry.base);
  const [saving, setSaving] = useState(false);
  const quick = entry.unit === "quick", unknown = entry.base.kcal === undefined;
  const ok = validAmount(amount) && (base.kcal ?? 0) <= 20_000 && !(quick && base.kcal === undefined);
  const unit = entry.unit === "portion" ? "Portionen" : quick ? "×" : entry.unit;
  const per = entry.unit === "portion" ? "je Portion" : quick ? "je Eintrag" : `je 100\u00a0${entry.unit}`;
  const save = async () => {
    if (!ok || saving) return;
    setSaving(true);
    try {
      const changed = JSON.stringify(base) !== JSON.stringify(entry.base);
      await db.entries.update(entry.id, { amount, meal, date, ...(changed && { base: JSON.parse(JSON.stringify(base)) as Nutrients }), ...(base.kcal !== entry.base.kcal && { partial: undefined }) });
      if (date !== entry.date) undoable(`${entry.name} verschoben: ${relativeDay(date, today)}, ${formatDate(date, "d. MMMM")}`, () => db.entries.put(entry));
      sheet?.close();
    } catch {
      setSaving(false);
      notSaved();
    }
  };
  const values = EDITABLE.map(([k, label, suffix]) => <NumField row key={k} label={label} suffix={suffix} max={k === "kcal" ? 20_000 : 5000} value={base[k]} onValue={(v) => setBase((old) => ({ ...old, [k]: v }))} />);
  return (
    <Page title={entry.name} subtitle={entry.brand}>
      <Card className="grid gap-4">
        <Total kcal={validAmount(amount) ? nutrientsOf({ ...entry, base, amount }).kcal : undefined} />
        {entry.partial && <Hint tone="warn">Bei Zutaten des Rezepts fehlen Kalorien, der Wert ist zu niedrig</Hint>}
        {entry.unit === "g" || entry.unit === "ml"
          ? <AmountInput basis={entry.unit} servings={food?.servings ?? []} value={amount} onValue={setAmount} />
          : <NumField label="Menge" suffix={unit} max={MAX} value={amount} onValue={setAmount} />}
        <MealChoice value={meal} onChange={setMeal} />
        <Field label="Tag" type="date" value={date} onChange={(e) => isISODate(e.target.value) && setDate(e.target.value)} />
        {(quick || unknown) && <div className="border-t pt-3"><p className="text-sm text-muted-foreground">{unknown ? `Kalorien fehlen, hier nachtragen, ${per}` : `Werte ${per}`}</p><div className="divide-y">{values}</div></div>}
        <Button className="h-12 text-base" disabled={!ok || saving} onClick={() => void save()}>Speichern</Button>
      </Card>
      {!quick && !unknown && <Card className="mt-3 py-1"><Fold title="Werte nur für diesen Eintrag ändern"><p className="text-sm text-muted-foreground">Angaben {per}. Oben speichern.</p><div className="divide-y">{values}</div></Fold></Card>}
      <Section title="Nährwerte">
        <NutritionTable base={base} baseLabel={per} factor={validAmount(amount) ? amount / entry.baseAmount : undefined} amountLabel="deine Menge" />
      </Section>
      <TextButton className="mt-2 text-destructive" onClick={() => { removeEntry(entry); sheet?.close(); }}>Eintrag löschen</TextButton>
    </Page>
  );
}
