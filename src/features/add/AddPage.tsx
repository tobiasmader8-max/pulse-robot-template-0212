import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Camera, ClipboardPaste } from "lucide-react";
import { toast } from "sonner";
import { Card, Choice, Field, NumField, Page, Section, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { isISODate, relativeDay, useToday } from "@/lib/dates";
import { addEntries, db, isMeal, MEAL_LABEL, MEALS, mealByTime, type Item, type Meal } from "@/lib/db";
import type { Nutrients } from "@/lib/nutrition";
import { FoodPicker } from "./FoodPicker";
import { PasteFood } from "./PasteFood";
import { PhotoFood } from "./PhotoFood";

/** Mahlzeit und Tag stehen in der Adresse, damit Zurück und Neuladen sie behalten. */
export function useSlot() {
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // Bleibt beim Wechsel der Mahlzeit gleich, damit ein halb ausgefülltes Formular offen bleibt.
  const visit: string = location.state?.visit ?? location.key;
  const [byTime] = useState(() => mealByTime());
  const m = params.get("meal"), d = params.get("date");
  const meal: Meal = isMeal(m) ? m : byTime;
  const date = isISODate(d) ? d : today;
  const setMeal = (next: Meal) => setParams((p) => { p.set("meal", next); return p; }, { replace: true, state: { visit } });
  const setScan = (scan: string) => setParams((p) => { p.set("scan", scan); return p; }, { replace: true, state: { visit } });
  return { visit, meal, date, today, setMeal, setScan, query: `meal=${meal}&date=${date}`, home: date === today ? "/" : `/?date=${date}` };
}

export const MealChoice = ({ value, onChange }: { value: Meal; onChange: (m: Meal) => void }) => (
  <Choice<Meal> label="Mahlzeit" value={value} onChange={onChange} options={MEALS.map((m) => ({ value: m, label: { breakfast: "Frühstück", lunch: "Mittag", dinner: "Abend", snack: "Snack" }[m] }))} />
);

function QuickAdd({ onAdd }: { onAdd: (name: string, base: Nutrients) => void }) {
  const [name, setName] = useState("");
  const [n, setN] = useState<Nutrients>({});
  const set = (k: keyof Nutrients) => (v?: number) => setN({ ...n, [k]: v });
  return (
    <Card>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (n.kcal !== undefined) onAdd(name.trim() || "Schnelleintrag", JSON.parse(JSON.stringify(n))); }}>
        <Field label="Bezeichnung, optional" value={name} onChange={(e) => setName(e.target.value)} />
        <NumField label="Energie" suffix="kcal" value={n.kcal} onValue={set("kcal")} />
        <div className="grid grid-cols-3 gap-2">
          <NumField label="Kohlenhydrate" value={n.carbs} onValue={set("carbs")} placeholder="g" />
          <NumField label="Eiweiß" value={n.protein} onValue={set("protein")} placeholder="g" />
          <NumField label="Fett" value={n.fat} onValue={set("fat")} placeholder="g" />
        </div>
        <Button type="submit" className="h-12" disabled={n.kcal === undefined}>Eintragen</Button>
      </form>
    </Card>
  );
}

export function AddPage() {
  const slot = useSlot();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [quick, setQuick] = useState(false);
  const recipes = useLiveQuery(() => db.recipes.orderBy("updatedAt").reverse().limit(5).toArray());
  const scan = params.get("scan"), paste = params.has("paste");
  const addItems = async (items: Item[]) => {
    await addEntries(items, slot.date, slot.meal);
    toast(items.length === 1 ? `${items[0].name} eingetragen` : `${items.length} Lebensmittel eingetragen`);
    navigate(slot.home);
  };
  return (
    <Page title={MEAL_LABEL[slot.meal]} back={slot.home} action={<span className="text-sm text-muted-foreground">{relativeDay(slot.date, slot.today)}</span>}>
      <div className="mb-4"><MealChoice value={slot.meal} onChange={slot.setMeal} /></div>
      {scan ? (
        <div className="mb-4"><Choice label="Scannen" value={scan === "food" ? "food" : "1"} onChange={slot.setScan} options={[{ value: "1", label: "Barcode" }, { value: "food", label: "Essen" }]} /></div>
      ) : !paste && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          <Button asChild variant="secondary" className="h-12"><Link to={`/add?scan=food&${slot.query}`}><Camera strokeWidth={1.5} />Fotografieren</Link></Button>
          <Button asChild variant="secondary" className="h-12"><Link to={`/add?paste=1&${slot.query}`}><ClipboardPaste strokeWidth={1.5} />Text einfügen</Link></Button>
        </div>
      )}
      {scan === "food" ? <PhotoFood key={slot.visit} onAdd={addItems} /> : paste ? <PasteFood key={slot.visit} onAdd={addItems} /> : <FoodPicker startScan={!!scan} focusSearch={params.has("search")} scanKey={slot.visit} onPick={(f) => navigate(`/food/${encodeURIComponent(f.id)}?${slot.query}`)} />}
      {!scan && !paste && (
        <>
          <Section title="Rezepte und Mahlzeiten">
            {recipes?.length ? (
              <ul className="rounded-2xl border bg-card px-4">
                {recipes.map((r) => <li key={r.id} className="border-b last:border-0"><Link to={`/recipes/${r.id}?${slot.query}`} className="flex min-h-12 items-center">{r.name}</Link></li>)}
              </ul>
            ) : <TextButton onClick={() => navigate("/recipes/new/edit")}>Erstes Rezept anlegen</TextButton>}
          </Section>
          <Section title="Ohne Lebensmittel">
            {quick ? <QuickAdd onAdd={async (name, base) => {
              await addEntries([{ name, base, baseAmount: 1, amount: 1, unit: "quick" }], slot.date, slot.meal);
              toast(`${name} eingetragen`);
              navigate(slot.home);
            }} /> : <TextButton onClick={() => setQuick(true)}>Nur Kalorien eintragen</TextButton>}
          </Section>
        </>
      )}
    </Page>
  );
}
