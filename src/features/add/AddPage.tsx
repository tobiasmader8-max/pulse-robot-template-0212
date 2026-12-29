import { lazy, Suspense, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Calculator, Camera, ClipboardPaste } from "lucide-react";
import { Card, Choice, Field, NoticeEmpty, NumField, Page, Section, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { formatDate, isISODate, relativeDay, useToday } from "@/lib/dates";
import { db, foodItem, isMeal, MEALS, type Food, type Item, type Meal } from "@/lib/db";
import { fmt, nutrientsOf, sum, type Nutrients } from "@/lib/nutrition";
import { RecipeList } from "@/features/recipes/RecipesPage";
import { FoodPicker } from "./FoodPicker";
import { defaultMeal, logItems, rememberMeal, useBatch } from "./log";
import { loadPaste, loadPhoto } from "./load";

const PasteFood = lazy(() => loadPaste().then((m) => ({ default: m.PasteFood })));
const PhotoFood = lazy(() => loadPhoto().then((m) => ({ default: m.PhotoFood })));

/** Mahlzeit und Tag stehen in der Adresse, damit Zurück und Neuladen sie behalten. */
export function useSlot() {
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // Bleibt beim Wechsel der Mahlzeit gleich, damit ein halb ausgefülltes Formular offen bleibt.
  const visit: string = location.state?.visit ?? location.key;
  const [byTime] = useState(() => defaultMeal());
  const m = params.get("meal"), d = params.get("date");
  const meal: Meal = isMeal(m) ? m : byTime;
  const date = isISODate(d) ? d : today;
  const setMeal = (next: Meal) => {
    rememberMeal(next);
    setParams((p) => { p.set("meal", next); return p; }, { replace: true, state: { ...location.state, visit } });
  };
  const setScan = (scan: string) => setParams((p) => { p.set("scan", scan); return p; }, { replace: true, state: { ...location.state, visit } });
  return { visit, meal, date, today, setMeal, setScan, query: `meal=${meal}&date=${date}`, home: date === today ? "/" : `/?date=${date}` };
}

export const MealChoice = ({ value, onChange }: { value: Meal; onChange: (m: Meal) => void }) => (
  <Choice<Meal> wide hideLabel label="Mahlzeit" value={value} onChange={onChange} options={MEALS.map((m) => ({ value: m, label: { breakfast: "Frühstück", lunch: "Mittag", dinner: "Abend", snack: "Snack" }[m], color: `var(--${m})` }))} />
);

function QuickAdd({ onAdd }: { onAdd: (name: string, base: Nutrients) => Promise<unknown> }) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [n, setN] = useState<Nutrients>({});
  const set = (k: keyof Nutrients) => (v?: number) => setN({ ...n, [k]: v });
  return (
    <Card>
      <form className="grid gap-3" onSubmit={async (e) => {
        e.preventDefault();
        if (n.kcal === undefined || saving) return;
        setSaving(true);
        await onAdd(name.trim() || "Schnelleintrag", JSON.parse(JSON.stringify(n)));
        setSaving(false);
      }}>
        <Field label="Bezeichnung, optional" value={name} onChange={(e) => setName(e.target.value)} />
        <NumField label="Energie" suffix="kcal" max={20_000} value={n.kcal} onValue={set("kcal")} />
        <div className="divide-y border-t">
          <NumField row label="Kohlenhydrate" suffix="g" value={n.carbs} onValue={set("carbs")} />
          <NumField row label="Eiweiß" suffix="g" value={n.protein} onValue={set("protein")} />
          <NumField row label="Fett" suffix="g" value={n.fat} onValue={set("fat")} />
        </div>
        <Button type="submit" className="h-12 text-base" disabled={saving || n.kcal === undefined || n.kcal > 20_000}>Eintragen</Button>
      </form>
    </Card>
  );
}

/** Eigene Rezepte und Mahlzeiten, beim Suchen nur die Treffer. */
function Recipes({ term, query }: { term: string; query: string }) {
  const all = useLiveQuery(() => db.recipes.orderBy("updatedAt").reverse().toArray());
  if (!all) return null;
  const items = term ? all.filter((r) => r.name.toLowerCase().includes(term.toLowerCase())) : all;
  if (term) return items.length ? <Section title="Rezepte und Mahlzeiten" className="mt-4"><RecipeList items={items} query={query} from="add" /></Section> : null;
  return (
    <>
      {items.length ? <RecipeList items={items} query={query} from="add" /> : <NoticeEmpty title="Noch keine Rezepte" />}
      <Link to={`/recipes/new/edit${query}`} state={{ from: "add" }} className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-needle">Rezept anlegen</Link>
    </>
  );
}

export function AddPage() {
  const slot = useSlot();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const scan = params.get("scan"), paste = params.has("paste"), quick = params.has("quick");
  const batch = useBatch();
  const added = useLiveQuery(async () => {
    const list = (await db.entries.bulkGet(batch)).filter((e) => !!e);
    return { n: list.length, kcal: sum(list.map(nutrientsOf)).total.kcal };
  }, [batch]);
  /** Zurück zur Liste, von der aus dieser Weg geöffnet wurde. Kam man direkt hierher, ist man fertig. */
  const addItems = async (items: Item[]) => {
    if (!(await logItems(items, slot))) return;
    if (location.state?.from === "add") navigate(-1);
    else navigate(slot.home, { replace: true });
  };
  const direct = async (f: Food) => void (await logItems([foodItem(f, f.lastAmount!)], slot));
  const day = slot.date === slot.today ? "" : formatDate(slot.date, "EEEEEE");
  const done = added?.n ? [day, `${added.n} eingetragen`, added.kcal !== undefined && `${fmt(added.kcal)} kcal`].filter(Boolean).join(", ") : undefined;
  return (
    <Page title={scan ? (scan === "food" ? "Foto" : "Barcode") : paste ? "Text einfügen" : quick ? "Nur Kalorien" : "Hinzufügen"} subtitle={done ?? relativeDay(slot.date, slot.today)} back={slot.home}
      action={done && <TextButton className="mx-0 px-3" onClick={() => navigate(slot.home, { replace: true })}>Fertig</TextButton>}>
      <div className="mb-3 mt-1"><MealChoice value={slot.meal} onChange={slot.setMeal} /></div>
      {scan && <div className="mb-3"><Choice wide hideLabel label="Scannen" value={scan === "food" ? "food" : "1"} onChange={slot.setScan} options={[{ value: "1", label: "Barcode" }, { value: "food", label: "Foto" }]} /></div>}
      <Suspense fallback={null}>
      {scan === "food" ? <PhotoFood key={slot.visit} onAdd={addItems} /> : paste ? <PasteFood key={slot.visit} onAdd={addItems} />
        : quick ? <QuickAdd key={slot.visit} onAdd={(name, base) => addItems([{ name, base, baseAmount: 1, amount: 1, unit: "quick" }])} />
        : <FoodPicker key={slot.visit} onDirect={direct} startScan={!!scan} focusSearch={params.has("search")} scanKey={slot.visit} usual={{ meal: slot.meal, query: `?${slot.query}` }} onPick={(f) => navigate(`/food/${encodeURIComponent(f.id)}?${slot.query}`, { state: { under: location } })}
            recipes={(term) => <Recipes term={term} query={`?${slot.query}`} />}
            tools={<div className="mt-2 flex gap-2">
              {([["scan=food", "Foto", Camera], ["paste=1", "Text einfügen", ClipboardPaste], ["quick=1", "Nur Kalorien", Calculator]] as const).map(([to, label, Icon]) => (
                <Button key={to} asChild variant="secondary" className="h-11 flex-auto gap-1.5 rounded-full px-2 max-[359px]:[&_svg]:hidden"><Link to={`/add?${to}&${slot.query}`} state={{ from: "add" }}><Icon strokeWidth={1.5} />{label}</Link></Button>
              ))}
            </div>} />}
      </Suspense>
    </Page>
  );
}
