import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Star } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Card, Choice, Hint, NoticeEmpty, NumField, Page, TextButton } from "@/components/kit";
import { NutritionTable } from "@/components/NutritionTable";
import { Button } from "@/components/ui/button";
import { MealChoice, useSlot } from "@/features/add/AddPage";
import { removeEntry } from "@/features/diary/DiaryPage";
import { addEntries, db, foodItem, SOURCE_LABEL, type Entry, type Food } from "@/lib/db";
import { fmt, nutrientsOf } from "@/lib/nutrition";
import { cn } from "@/lib/utils";
import { Rating } from "./Rating";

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

const Head = ({ kcal, detail }: { kcal?: number; detail: string }) => (
  <p className="text-5xl font-semibold leading-none">{kcal === undefined ? "–" : fmt(kcal)}<span className="ml-2 text-base font-normal text-muted-foreground">kcal {detail}</span></p>
);

export function FoodPage() {
  const { id = "" } = useParams();
  const food = useLiveQuery(async () => (await db.foods.get(id)) ?? null, [id]);
  if (food === undefined) return null;
  if (food === null) return <Page title="Nicht gefunden" back="/"><NoticeEmpty title="Dieses Lebensmittel gibt es hier nicht mehr" /></Page>;
  return <FoodView key={food.id} food={food} />;
}

function FoodView({ food }: { food: Food }) {
  const slot = useSlot();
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
    <Page title={food.name} back={`/add?${slot.query}`} action={
      <button type="button" aria-label="Favorit" aria-pressed={food.favorite === 1} onClick={() => void db.foods.update(food.id, { favorite: food.favorite ? 0 : 1 })} className="-mr-3 grid size-11 shrink-0 place-items-center self-start rounded-lg">
        <Star className={cn("size-5", food.favorite && "fill-needle text-needle")} strokeWidth={1.5} />
      </button>}>
      <div className="flex items-start gap-4">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          {food.brand && <>{food.brand}<br /></>}Quelle: {food.source === "off" ? <a className="underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://world.openfoodfacts.org/product/${food.barcode}`}>Open Food Facts</a> : SOURCE_LABEL[food.source]}
        </p>
        {food.image && <img src={food.image} alt="" referrerPolicy="no-referrer" className="h-20 max-w-24 rounded-lg bg-white object-contain" onError={(e) => { e.currentTarget.hidden = true; }} />}
      </div>
      <Card className="mt-4 grid gap-4">
        <Head kcal={ok && food.per100.kcal !== undefined ? (food.per100.kcal * amount) / 100 : undefined} detail={ok ? `in ${fmt(amount, 1)} ${food.basis}` : ""} />
        {food.per100.kcal === undefined && <Hint tone="warn">Die Kalorien fehlen in der Datenbank. Ergänze sie unten, sonst zählt der Eintrag nicht mit.</Hint>}
        <AmountInput basis={food.basis} servings={food.servings} value={amount} onValue={setAmount} />
        <MealChoice value={slot.meal} onChange={slot.setMeal} />
        <Button className="h-12 text-base" disabled={!ok || saving} onClick={add}>Eintragen</Button>
      </Card>
      <div className="mt-4 grid gap-4">
        <NutritionTable base={food.per100} baseLabel={`je 100 ${food.basis}`} factor={ok ? amount / 100 : undefined} amountLabel={ok ? `${fmt(amount, 1)} ${food.basis}` : undefined} />
        <Rating food={food} />
      </div>
      <Link to={`/own/${encodeURIComponent(food.id)}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-needle">{food.source === "own" ? "Bearbeiten" : "Werte stimmen nicht? Korrigieren"}</Link>
    </Page>
  );
}

export function EntryPage() {
  const { id = "" } = useParams();
  const data = useLiveQuery(async () => {
    const entry = await db.entries.get(id);
    return entry ? { entry, food: entry.foodId ? await db.foods.get(entry.foodId) : undefined } : null;
  }, [id]);
  if (data === undefined) return null;
  if (data === null) return <Page title="Nicht gefunden" back="/"><NoticeEmpty title="Diesen Eintrag gibt es nicht mehr" /></Page>;
  return <EntryView key={id} {...data} />;
}

function EntryView({ entry, food }: { entry: Entry; food?: Food }) {
  const navigate = useNavigate();
  const [amount, setAmount] = useState<number | undefined>(entry.amount);
  const [meal, setMeal] = useState(entry.meal);
  const ok = validAmount(amount);
  const unit = entry.unit === "portion" ? "Portionen" : entry.unit === "quick" ? "×" : entry.unit;
  const home = `/?date=${entry.date}`;
  return (
    <Page title={entry.name} back={home}>
      <Card className="grid gap-4">
        <Head kcal={ok ? nutrientsOf({ ...entry, amount }).kcal : undefined} detail="" />
        {entry.unit === "g" || entry.unit === "ml"
          ? <AmountInput basis={entry.unit} servings={food?.servings ?? []} value={amount} onValue={setAmount} />
          : <NumField label="Menge" suffix={unit} value={amount} onValue={setAmount} />}
        <MealChoice value={meal} onChange={setMeal} />
        <Button className="h-12 text-base" disabled={!ok} onClick={async () => { await db.entries.update(entry.id, { amount, meal }); navigate(home); }}>Speichern</Button>
      </Card>
      <div className="mt-4">
        <NutritionTable base={entry.base} baseLabel={entry.unit === "portion" ? "je Portion" : entry.unit === "quick" ? "je Eintrag" : `je 100 ${entry.unit}`} factor={ok ? amount / entry.baseAmount : undefined} amountLabel="deine Menge" />
      </div>
      <TextButton className="mt-2 text-destructive" onClick={() => { removeEntry(entry); navigate(home); }}>Eintrag löschen</TextButton>
    </Page>
  );
}
