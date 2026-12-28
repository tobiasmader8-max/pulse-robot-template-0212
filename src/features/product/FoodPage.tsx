import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Star } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Card, Choice, Hint, NoticeEmpty, NumField, Page, Section, TextButton, Total } from "@/components/kit";
import { useSheet } from "@/components/sheet";
import { NutritionTable } from "@/components/NutritionTable";
import { Button } from "@/components/ui/button";
import { MealChoice, useSlot } from "@/features/add/AddPage";
import { removeEntry } from "@/features/diary/DiaryPage";
import { addEntries, db, foodItem, SOURCE_LABEL, type Entry, type Food } from "@/lib/db";
import { fmt, nutrientsOf } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

const MAX = 10_000;
export const validAmount = (n: number | undefined): n is number => n !== undefined && n > 0 && n <= MAX;

/** Menge in g/ml oder als Vielfaches einer Portion. value ist immer in der Grundeinheit. */
function AmountInput({ basis, servings, value, onValue }: { basis: string; servings: Food["servings"]; value: number | undefined; onValue: (n?: number) => void }) {
  const [unit, setUnit] = useState(0);
  const size = unit === 0 ? 1 : servings[unit - 1].amount;
  return (
    <div className="grid gap-3">
      {servings.length > 0 && (
        <Choice label="Einheit" value={unit} onChange={(u) => { setUnit(u); onValue(u === 0 ? value : servings[u - 1].amount); }}
          options={[{ value: 0, label: basis === "ml" ? "Milliliter" : "Gramm" }, ...servings.slice(0, 3).map((s, i) => ({ value: i + 1, label: s.label, hint: `${fmt(s.amount, 1)} ${basis}` }))]} />
      )}
      <NumField key={unit} label="Menge" suffix={unit === 0 ? basis : "×"} value={value === undefined ? undefined : value / size}
        onValue={(n) => onValue(n === undefined ? undefined : n * size)} onFocus={(e) => e.target.select()} />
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
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const [amount, setAmount] = useState<number | undefined>(food.lastAmount ?? food.servings[0]?.amount ?? 100);
  const [saving, setSaving] = useState(false);
  const ok = validAmount(amount);
  const add = async () => {
    if (!ok || saving) return;
    setSaving(true);
    await addEntries([foodItem(food, amount)], slot.date, slot.meal);
    toast(`${food.name} eingetragen`);
    navigate(slot.home);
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
        <Button className="h-12 text-base" disabled={!ok || saving} onClick={add}>Eintragen</Button>
      </Card>
      <Section title="Nährwerte">
        <NutritionTable base={food.per100} baseLabel={`je 100 ${food.basis}`} factor={ok ? amount / 100 : undefined} amountLabel={ok ? `${fmt(amount, 1)} ${food.basis}` : undefined} />
        <p className="mt-3 text-sm text-muted-foreground">Quelle: {food.source === "off" ? <a className="underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://world.openfoodfacts.org/product/${food.barcode}`}>Open Food Facts</a> : SOURCE_LABEL[food.source]}</p>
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

function EntryView({ entry, food }: { entry: Entry; food?: Food }) {
  const sheet = useSheet();
  const [amount, setAmount] = useState<number | undefined>(entry.amount);
  const [meal, setMeal] = useState(entry.meal);
  const ok = validAmount(amount);
  const unit = entry.unit === "portion" ? "Portionen" : entry.unit === "quick" ? "×" : entry.unit;
  return (
    <Page title={entry.name} subtitle={entry.brand}>
      <Card className="grid gap-4">
        <Total kcal={ok ? nutrientsOf({ ...entry, amount }).kcal : undefined} />
        {entry.unit === "g" || entry.unit === "ml"
          ? <AmountInput basis={entry.unit} servings={food?.servings ?? []} value={amount} onValue={setAmount} />
          : <NumField label="Menge" suffix={unit} value={amount} onValue={setAmount} />}
        <MealChoice value={meal} onChange={setMeal} />
        <Button className="h-12 text-base" disabled={!ok} onClick={async () => { await db.entries.update(entry.id, { amount, meal }); sheet?.close(); }}>Speichern</Button>
      </Card>
      <Section title="Nährwerte">
        <NutritionTable base={entry.base} baseLabel={entry.unit === "portion" ? "je Portion" : entry.unit === "quick" ? "je Eintrag" : `je 100 ${entry.unit}`} factor={ok ? amount / entry.baseAmount : undefined} amountLabel="deine Menge" />
      </Section>
      <TextButton className="mt-2 text-destructive" onClick={() => { removeEntry(entry); sheet?.close(); }}>Eintrag löschen</TextButton>
    </Page>
  );
}
