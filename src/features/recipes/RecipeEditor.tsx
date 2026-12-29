import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Trash2 } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Card, Choice, Field, Hint, NoticeEmpty, NumField, Page, Section, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { FoodPicker } from "@/features/add/FoodPicker";
import { db, foodItem, newId, type Item, type Recipe } from "@/lib/db";
import { Confirm } from "@/components/Confirm";
import { notSaved } from "@/lib/notify";
import { fmt, perPortion } from "@/lib/nutrition";
import { readDraft, writeDraft } from "@/lib/recipe-draft";

/** Vorausgefüllte Mahlzeit aus dem Tagebuch. id trennt sie vom Entwurf eines neuen Rezepts. */
export type Prefill = { id: string; name: string; items: Item[] };

export default function RecipeEditor() {
  const { id = "new" } = useParams();
  const prefill = useLocation().state?.prefill as Prefill | undefined;
  const recipe = useLiveQuery(async () => (id === "new" ? undefined : await db.recipes.get(id)) ?? null, [id]);
  if (recipe === undefined) return null;
  if (recipe === null && id !== "new") return <Page title="Nicht gefunden" back="/recipes"><NoticeEmpty title="Dieses Rezept gibt es nicht mehr" /></Page>;
  return <Editor key={prefill?.id ?? id} id={prefill?.id ?? id} recipe={recipe} prefill={prefill} />;
}

type Row = Omit<Item, "amount"> & { key: string; amount?: number };
type Draft = { kind: Recipe["kind"]; name: string; portions?: number; rows: Row[] };
/** Inhalt ohne die Zeilenschlüssel, zum Vergleichen */
const content = (d: Draft) => JSON.stringify({ ...d, rows: d.rows.map(({ key: _, ...r }) => r) });

function Editor({ id, recipe, prefill }: { id: string; recipe: Recipe | null; prefill?: Prefill }) {
  const navigate = useNavigate();
  const { search, state } = useLocation();
  const [start] = useState<Draft>(() => ({
    kind: recipe?.kind ?? (prefill ? "meal" : "recipe"), name: recipe?.name ?? prefill?.name ?? "", portions: recipe?.portions ?? (prefill ? 1 : 2),
    rows: (recipe?.items ?? prefill?.items ?? []).map((i) => ({ ...i, key: newId() })),
  }));
  const [d, setD] = useState<Draft>(() => readDraft<Draft>(id, !prefill) ?? start);
  const [error, setError] = useState<{ field: string; text: string }>();
  const [added, setAdded] = useState<string>();
  const { kind, name, portions, rows } = d;
  const dirty = content(d) !== content(start);
  const saved = useRef(false);
  useEffect(() => { if (!saved.current) writeDraft(id, !prefill, dirty ? d : undefined); }, [id, prefill, dirty, d]);
  const set = (x: Partial<Draft>) => { setError(undefined); setD((old) => ({ ...old, ...x })); };
  const setRows = (change: (old: Row[]) => Row[]) => { setError(undefined); setD((old) => ({ ...old, rows: change(old.rows) })); };
  const list = useRef<HTMLDivElement>(null);

  // Die Auswahl ist ein eigener Schritt im Verlauf, damit Zurück nur sie schließt.
  const params = new URLSearchParams(search), picking = params.has("zutat");
  const pick = () => { const p = new URLSearchParams(search); p.set("zutat", "1"); navigate(`?${p}`, { state: { ...state, picker: true } }); };
  const unpick = () => {
    if (state?.picker) return navigate(-1);
    params.delete("zutat");
    navigate(`?${params}`, { replace: true, state });
  };
  // Zurück im Rezept steht der Cursor in der Menge der neuen Zutat.
  useEffect(() => {
    if (picking || !added) return;
    list.current?.querySelector<HTMLInputElement>(`[data-row="${added}"] input`)?.focus();
    setAdded(undefined);
  }, [picking, added]);

  if (picking)
    return (
      <Page title="Zutat hinzufügen" onBack={unpick}>
        <FoodPicker onPick={(f) => {
          const key = newId();
          setRows((old) => [...old, { ...foodItem(f, f.lastAmount ?? f.servings[0]?.amount ?? 100), key }]);
          setAdded(key);
          unpick();
        }} />
      </Page>
    );

  const count = kind === "meal" ? 1 : portions;
  const items = rows.map(({ key: _key, ...r }) => ({ ...r, amount: r.amount ?? 0 }));
  const kcal = count ? perPortion(items, count).kcal : undefined;
  const unknown = rows.filter((r) => r.base.kcal === undefined).length;
  const save = async () => {
    const empty = rows.find((r) => !r.amount || r.amount > 10_000);
    const problem = !name.trim() ? { field: "name", text: "Bitte einen Namen eingeben" }
      : !count || count > 100 ? { field: "portions", text: "Bitte die Zahl der Portionen eingeben, höchstens 100" }
      : !rows.length ? { field: "items", text: "Füge mindestens eine Zutat hinzu" }
      : empty ? { field: empty.key, text: "Bitte eine Menge bis 10.000 eingeben" } : undefined;
    setError(problem);
    if (problem) return document.querySelector<HTMLElement>(`[data-field="${problem.field}"]`)?.focus();
    const target = recipe?.id ?? newId();
    try {
      await db.recipes.put({ id: target, kind, name: name.trim(), portions: count!, items, updatedAt: Date.now() });
    } catch {
      return notSaved();
    }
    saved.current = true;
    writeDraft(id, !prefill, undefined);
    navigate(`/recipes/${target}${search}`, { replace: true, state: state?.from && { from: state.from } });
  };
  const at = (field: string) => ({ "data-field": field, error: error?.field === field ? error.text : undefined });
  return (
    <Page title={recipe ? "Bearbeiten" : kind === "recipe" ? "Neues Rezept" : "Neue Mahlzeit"} back="/recipes">
      <Card className="grid gap-4">
        <Choice<Recipe["kind"]> wide hideLabel label="Art" value={kind} onChange={(kind) => set({ kind })} options={[{ value: "recipe", label: "Rezept" }, { value: "meal", label: "Mahlzeit" }]} />
        <Hint>{kind === "recipe" ? "Gekochtes mit mehreren Portionen, wird portionsweise eingetragen" : "Oft zusammen Gegessenes, jede Zutat wird einzeln eingetragen"}</Hint>
        <Field {...at("name")} label="Name" value={name} onChange={(e) => set({ name: e.target.value })} />
        {kind === "recipe" && <NumField {...at("portions")} label="Ergibt" suffix="Portionen" value={portions} onValue={(portions) => set({ portions })} />}
      </Card>
      <Section title="Zutaten" action={kcal !== undefined && <span className="text-sm tabular-nums text-muted-foreground"><span className="font-medium text-foreground">{fmt(kcal)} kcal</span> {kind === "recipe" ? "je Portion" : "gesamt"}</span>}>
        <Card className="py-1">
          <div ref={list}>
          {rows.length > 0 && <ul className="divide-y border-b">
            {rows.map((r) => (
              <li key={r.key} data-row={r.key} className="flex items-center gap-1">
                <NumField row {...at(r.key)} label={r.base.kcal === undefined ? `${r.name}, ohne Kalorien` : r.name} suffix={r.unit === "portion" || r.unit === "quick" ? "×" : r.unit} max={10_000} className="pr-8" value={r.amount} onValue={(amount) => setRows((all) => all.map((x) => (x.key === r.key ? { ...x, amount } : x)))} />
                <button type="button" aria-label={`${r.name} entfernen`} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))} className="-mr-3 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground"><Trash2 className="size-4" strokeWidth={1.5} /></button>
              </li>
            ))}
          </ul>}
          </div>
          <TextButton data-field="items" onClick={pick}><Plus className="size-4" strokeWidth={1.5} />Zutat hinzufügen</TextButton>
          {error?.field === "items" && <p role="alert" className="pb-3 text-sm text-destructive">{error.text}</p>}
        </Card>
        {unknown > 0 && <p className="mt-2 text-sm">{unknown === 1 ? "Eine Zutat hat" : `${unknown} Zutaten haben`} keine Kalorienangabe und {unknown === 1 ? "fehlt" : "fehlen"} in der Summe</p>}
      </Section>
      <Button className="mt-4 h-12 w-full text-base" onClick={() => void save()}>Speichern</Button>
      {dirty && (
        <Confirm title={recipe ? "Änderungen verwerfen?" : "Entwurf verwerfen?"} text="Was du hier geändert hast, ist dann weg." action="Verwerfen" run={() => { setError(undefined); setD(start); }}>
          {(ask) => <TextButton className="mt-2 text-destructive" onClick={ask}>{recipe ? "Änderungen verwerfen" : "Entwurf verwerfen"}</TextButton>}
        </Confirm>
      )}
    </Page>
  );
}
