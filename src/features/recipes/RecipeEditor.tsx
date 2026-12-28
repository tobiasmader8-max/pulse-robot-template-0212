import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Trash2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { Card, Choice, Field, Hint, NoticeEmpty, NumField, Page } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { FoodPicker } from "@/features/add/FoodPicker";
import { db, foodItem, newId, type Item, type Recipe } from "@/lib/db";
import { fmt, perPortion } from "@/lib/nutrition";

export default function RecipeEditor() {
  const { id = "new" } = useParams();
  const recipe = useLiveQuery(async () => (id === "new" ? undefined : await db.recipes.get(id)) ?? null, [id]);
  if (recipe === undefined) return null;
  if (recipe === null && id !== "new") return <Page title="Nicht gefunden" back="/recipes"><NoticeEmpty title="Dieses Rezept gibt es nicht mehr" /></Page>;
  return <Editor key={id} recipe={recipe} />;
}

type Row = Omit<Item, "amount"> & { key: string; amount?: number };

function Editor({ recipe }: { recipe: Recipe | null }) {
  const navigate = useNavigate();
  const [kind, setKind] = useState<Recipe["kind"]>(recipe?.kind ?? "recipe");
  const [name, setName] = useState(recipe?.name ?? "");
  const [portions, setPortions] = useState<number | undefined>(recipe?.portions ?? 2);
  const [rows, setRows] = useState<Row[]>(() => recipe?.items.map((i) => ({ ...i, key: newId() })) ?? []);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string>();

  if (picking)
    return (
      <Page title="Zutat hinzufügen" onBack={() => setPicking(false)}>
        <FoodPicker onPick={(f) => { setRows([...rows, { ...foodItem(f, f.lastAmount ?? f.servings[0]?.amount ?? 100), key: newId() }]); setPicking(false); }} />
      </Page>
    );

  const count = kind === "meal" ? 1 : portions;
  const items = rows.map(({ key: _key, ...r }) => ({ ...r, amount: r.amount ?? 0 }));
  const kcal = count ? perPortion(items, count).kcal : undefined;
  const save = async () => {
    const problem = !name.trim() ? "Bitte einen Namen eingeben" : !rows.length ? "Füge mindestens eine Zutat hinzu"
      : rows.some((r) => !r.amount) ? "Bitte bei jeder Zutat eine Menge eingeben" : !count || count > 100 ? "Bitte die Zahl der Portionen eingeben, höchstens 100" : undefined;
    if (problem) return setError(problem);
    const id = recipe?.id ?? newId();
    await db.recipes.put({ id, kind, name: name.trim(), portions: count!, items, updatedAt: Date.now() });
    navigate(`/recipes/${id}`, { replace: true });
  };
  return (
    <Page title={recipe ? "Bearbeiten" : kind === "recipe" ? "Neues Rezept" : "Neue Mahlzeit"} back="/recipes">
      <Card className="grid gap-4">
        <Choice<Recipe["kind"]> label="Art" value={kind} onChange={setKind} options={[{ value: "recipe", label: "Rezept" }, { value: "meal", label: "Mahlzeit" }]} />
        <Hint>{kind === "recipe" ? "Gekochtes mit mehreren Portionen, wird portionsweise eingetragen" : "Oft zusammen Gegessenes, jede Zutat wird einzeln eingetragen"}</Hint>
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        {kind === "recipe" && <NumField label="Ergibt" suffix="Portionen" value={portions} onValue={setPortions} />}
      </Card>
      <ul className="mt-3 grid gap-3">
        {rows.map((r) => (
          <li key={r.key}><Card className="flex items-end gap-2">
            <div className="min-w-0 flex-1"><NumField label={r.name} suffix={r.unit === "portion" ? "Portionen" : r.unit === "quick" ? "×" : r.unit} value={r.amount} onValue={(amount) => setRows((all) => all.map((x) => (x.key === r.key ? { ...x, amount } : x)))} /></div>
            <button type="button" aria-label={`${r.name} entfernen`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="-mr-2 grid size-12 place-items-center rounded-lg text-muted-foreground"><Trash2 className="size-4" strokeWidth={1.5} /></button>
          </Card></li>
        ))}
      </ul>
      <Button variant="secondary" className="mt-3 h-12 w-full" onClick={() => setPicking(true)}>Zutat hinzufügen</Button>
      {kcal !== undefined && <p className="mt-4 text-sm"><span className="font-semibold">{fmt(kcal)} kcal</span> {kind === "recipe" ? "je Portion" : "gesamt"}</p>}
      {error && <div className="mt-4"><Hint tone="warn">{error}</Hint></div>}
      <Button className="mt-4 h-12 w-full text-base" onClick={save}>Speichern</Button>
    </Page>
  );
}
