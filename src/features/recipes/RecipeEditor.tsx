import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Trash2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { Card, Choice, Field, Hint, NoticeEmpty, NumField, Page, Section, TextButton } from "@/components/kit";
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
        <Choice<Recipe["kind"]> wide hideLabel label="Art" value={kind} onChange={setKind} options={[{ value: "recipe", label: "Rezept" }, { value: "meal", label: "Mahlzeit" }]} />
        <Hint>{kind === "recipe" ? "Gekochtes mit mehreren Portionen, wird portionsweise eingetragen" : "Oft zusammen Gegessenes, jede Zutat wird einzeln eingetragen"}</Hint>
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        {kind === "recipe" && <NumField label="Ergibt" suffix="Portionen" value={portions} onValue={setPortions} />}
      </Card>
      <Section title="Zutaten" action={kcal !== undefined && <span className="text-sm tabular-nums text-muted-foreground"><span className="font-medium text-foreground">{fmt(kcal)} kcal</span> {kind === "recipe" ? "je Portion" : "gesamt"}</span>}>
        <Card className="py-1">
          {rows.length > 0 && <ul className="divide-y border-b">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center gap-1">
                <NumField row label={r.name} suffix={r.unit === "portion" || r.unit === "quick" ? "×" : r.unit} className="pr-8" value={r.amount} onValue={(amount) => setRows((all) => all.map((x) => (x.key === r.key ? { ...x, amount } : x)))} />
                <button type="button" aria-label={`${r.name} entfernen`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="-mr-3 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground"><Trash2 className="size-4" strokeWidth={1.5} /></button>
              </li>
            ))}
          </ul>}
          <TextButton onClick={() => setPicking(true)}><Plus className="size-4" strokeWidth={1.5} />Zutat hinzufügen</TextButton>
        </Card>
      </Section>
      {error && <div className="mt-4"><Hint tone="warn">{error}</Hint></div>}
      <Button className="mt-4 h-12 w-full text-base" onClick={save}>Speichern</Button>
    </Page>
  );
}
