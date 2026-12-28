import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Calculator, Camera, ClipboardPaste } from "lucide-react";
import { toast } from "sonner";
import { Card, Choice, Field, NoticeEmpty, NumField, Page, Section, TILE } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { isISODate, relativeDay, useToday } from "@/lib/dates";
import { addEntries, db, isMeal, MEALS, mealByTime, type Item, type Meal } from "@/lib/db";
import type { Nutrients } from "@/lib/nutrition";
import { RecipeList } from "@/features/recipes/RecipesPage";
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
  const setMeal = (next: Meal) => setParams((p) => { p.set("meal", next); return p; }, { replace: true, state: { ...location.state, visit } });
  const setScan = (scan: string) => setParams((p) => { p.set("scan", scan); return p; }, { replace: true, state: { visit } });
  return { visit, meal, date, today, setMeal, setScan, query: `meal=${meal}&date=${date}`, home: date === today ? "/" : `/?date=${date}` };
}

export const MealChoice = ({ value, onChange }: { value: Meal; onChange: (m: Meal) => void }) => (
  <Choice<Meal> wide hideLabel label="Mahlzeit" value={value} onChange={onChange} options={MEALS.map((m) => ({ value: m, label: { breakfast: "Frühstück", lunch: "Mittag", dinner: "Abend", snack: "Snack" }[m] }))} />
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
        <div className="divide-y border-t">
          <NumField row label="Kohlenhydrate" suffix="g" value={n.carbs} onValue={set("carbs")} />
          <NumField row label="Eiweiß" suffix="g" value={n.protein} onValue={set("protein")} />
          <NumField row label="Fett" suffix="g" value={n.fat} onValue={set("fat")} />
        </div>
        <Button type="submit" className="h-12 text-base" disabled={n.kcal === undefined}>Eintragen</Button>
      </form>
    </Card>
  );
}

/** Eigene Rezepte und Mahlzeiten, beim Suchen nur die Treffer. */
function Recipes({ term, query }: { term: string; query: string }) {
  const all = useLiveQuery(() => db.recipes.orderBy("updatedAt").reverse().toArray());
  if (!all) return null;
  const items = term ? all.filter((r) => r.name.toLowerCase().includes(term.toLowerCase())) : all;
  if (term) return items.length ? <Section title="Rezepte und Mahlzeiten" className="mt-4"><RecipeList items={items} query={query} /></Section> : null;
  return (
    <>
      {items.length ? <RecipeList items={items} query={query} /> : <NoticeEmpty title="Noch keine Rezepte" />}
      <Link to="/recipes/new/edit" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-needle">Rezept anlegen</Link>
    </>
  );
}

export function AddPage() {
  const slot = useSlot();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const scan = params.get("scan"), paste = params.has("paste"), quick = params.has("quick");
  const addItems = async (items: Item[]) => {
    await addEntries(items, slot.date, slot.meal);
    toast(items.length === 1 ? `${items[0].name} eingetragen` : `${items.length} Lebensmittel eingetragen`);
    navigate(slot.home);
  };
  return (
    <Page title={scan ? "Scannen" : paste ? "Text einfügen" : quick ? "Nur Kalorien" : "Hinzufügen"} subtitle={relativeDay(slot.date, slot.today)} back={slot.home}>
      <div className="mb-3 mt-1"><MealChoice value={slot.meal} onChange={slot.setMeal} /></div>
      {scan && <div className="mb-3"><Choice wide hideLabel label="Scannen" value={scan === "food" ? "food" : "1"} onChange={slot.setScan} options={[{ value: "1", label: "Barcode" }, { value: "food", label: "Essen" }]} /></div>}
      {scan === "food" ? <PhotoFood key={slot.visit} onAdd={addItems} /> : paste ? <PasteFood key={slot.visit} onAdd={addItems} />
        : quick ? <QuickAdd key={slot.visit} onAdd={(name, base) => addItems([{ name, base, baseAmount: 1, amount: 1, unit: "quick" }])} />
        : <FoodPicker key={slot.visit} startScan={!!scan} focusSearch={params.has("search")} scanKey={slot.visit} usual={{ meal: slot.meal, query: `?${slot.query}` }} onPick={(f) => navigate(`/food/${encodeURIComponent(f.id)}?${slot.query}`, { state: { under: location } })}
            recipes={(term) => <Recipes term={term} query={`?${slot.query}`} />}
            tools={<div className="mt-3 grid grid-cols-3 gap-2">
              {([["scan=food", "Fotografieren", Camera], ["paste=1", "Text einfügen", ClipboardPaste], ["quick=1", "Nur Kalorien", Calculator]] as const).map(([to, label, Icon]) => (
                <Button key={to} asChild variant="secondary" className={TILE}><Link to={`/add?${to}&${slot.query}`}><Icon strokeWidth={1.5} />{label}</Link></Button>
              ))}
            </div>} />}
    </Page>
  );
}
