import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Card, Choice, Field, Fold, Hint, NoticeEmpty, NumField, Page, Section, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { normalizeBarcode } from "@/lib/barcode";
import { correctFood, db, deleteFood, newId, saveFood, type Food } from "@/lib/db";
import { Confirm } from "@/components/Confirm";
import { MAIN_KEYS, metaOf, MICRO_KEYS, NUTRIENT_KEYS, type NutrientKey, type Nutrients } from "@/lib/nutrition";

/** Welches Feld nicht stimmt und warum */
type Problem = [field: "name" | "barcode" | NutrientKey, text: string];
const problemWith = (name: string, n: Nutrients, basis: "g" | "ml"): Problem | undefined => {
  if (!name.trim()) return ["name", "Bitte einen Namen eingeben"];
  if (n.kcal === undefined) return ["kcal", "Bitte die Energie in kcal eingeben"];
  if (n.kcal > 950) return ["kcal", "Mehr als 950 kcal je 100 sind nicht möglich. Hast du kJ statt kcal abgelesen?"];
  const grams = (n.fat ?? 0) + (n.carbs ?? 0) + (n.protein ?? 0) + (n.fiber ?? 0) + (n.salt ?? 0);
  if (basis === "g" && grams > 105) return ["fat", "Die Nährwerte ergeben zusammen mehr als 100 g. Prüfe, ob alle Werte je 100 g gelten."];
  if ((n.sugar ?? 0) > (n.carbs ?? Infinity)) return ["sugar", "Zucker ist Teil der Kohlenhydrate und kann nicht höher sein"];
  if ((n.satFat ?? 0) > (n.fat ?? Infinity)) return ["satFat", "Gesättigte Fettsäuren sind Teil des Fetts und können nicht höher sein"];
  return undefined;
};

export function OwnFoodForm({ initial, onSaved, onCancel }: { initial: Partial<Food>; onSaved: (f: Food) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial.name ?? "");
  const [brand, setBrand] = useState(initial.brand ?? "");
  const [barcode, setBarcode] = useState(initial.barcode ?? "");
  const [basis, setBasis] = useState<"g" | "ml">(initial.basis ?? "g");
  const [n, setN] = useState<Nutrients>(initial.per100 ?? {});
  const [serving, setServing] = useState(initial.servings?.[0]?.amount);
  const [error, setError] = useState<Problem>();
  const form = useRef<HTMLFormElement>(null);
  const at = (field: Problem[0]) => ({ "data-field": field, error: error?.[0] === field ? error[1] : undefined });
  const input = (k: NutrientKey) => <NumField row key={k} {...at(k)} label={metaOf(k).label} suffix={metaOf(k).unit} value={n[k]} onValue={(v) => { setError(undefined); setN((old) => ({ ...old, [k]: v })); }} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcode.trim() ? normalizeBarcode(barcode) : undefined;
    const problem: Problem | undefined = barcode.trim() && !code ? ["barcode", "Die Barcode-Nummer stimmt nicht"] : problemWith(name, n, basis);
    setError(problem);
    if (problem) return form.current?.querySelector<HTMLInputElement>(`[data-field="${problem[0]}"]`)?.focus();
    // Eine Korrektur wird als eigenes Lebensmittel gespeichert und hat beim Scannen Vorrang.
    const corrects = initial.id && initial.source !== "own" ? initial.id : undefined;
    const [first, ...others] = initial.servings ?? [];
    // Bild, Favorit, Alkohol, übliche Menge und weitere Portionen bleiben erhalten.
    const food: Food = {
      ...initial,
      id: initial.source === "own" ? initial.id! : `own:${newId()}`,
      source: "own",
      name: name.trim(),
      brand: brand.trim() || undefined,
      barcode: code,
      basis,
      per100: Object.fromEntries(NUTRIENT_KEYS.filter((k) => n[k] !== undefined).map((k) => [k, n[k]])),
      servings: [...(serving && serving > 0 ? [{ label: first && (first.amount === serving || !/\d/.test(first.label)) ? first.label : "Portion", amount: serving }] : []), ...others],
      updatedAt: Date.now(),
    };
    onSaved(await (corrects ? correctFood(food, corrects) : saveFood(food)));
  };
  return (
    <form ref={form} noValidate onSubmit={submit} className="grid gap-4">
      <Card className="grid gap-3">
        <Field {...at("name")} label="Name" value={name} onChange={(e) => { setError(undefined); setName(e.target.value); }} />
        <Field label="Marke, optional" value={brand} onChange={(e) => setBrand(e.target.value)} />
        <Field {...at("barcode")} label="Barcode, optional" inputMode="numeric" value={barcode} onChange={(e) => { setError(undefined); setBarcode(e.target.value); }} />
        <Choice<"g" | "ml"> label="Die Nährwerte gelten je" value={basis} onChange={setBasis} options={[{ value: "g", label: "100 g" }, { value: "ml", label: "100 ml" }]} />
        <NumField label="Portionsgröße, optional" suffix={basis} value={serving} onValue={setServing} />
      </Card>
      <Section title={`Nährwerte je 100 ${basis}`} className="mt-2">
        <Card className="divide-y py-1">
          {MAIN_KEYS.map(input)}
          <Fold title="Vitamine und Mineralstoffe"><div className="divide-y border-t">{MICRO_KEYS.map(input)}</div></Fold>
        </Card>
        <div className="mt-2"><Hint>Was nicht auf der Packung steht, einfach leer lassen</Hint></div>
      </Section>
      <Button type="submit" className="h-12 text-base">Speichern</Button>
      <TextButton onClick={onCancel}>Abbrechen</TextButton>
    </form>
  );
}

export function OwnFoodPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { search, state } = useLocation();
  // Tag, Mahlzeit und die Seite unter dem Fenster bleiben erhalten.
  const show = (foodId: string) => navigate(`/food/${encodeURIComponent(foodId)}${search}`, { replace: true, state });
  const food = useLiveQuery(async () => (await db.foods.get(id)) ?? null, [id]);
  if (food === undefined) return null;
  if (food === null) return <Page title="Nicht gefunden" back="/"><NoticeEmpty title="Dieses Lebensmittel gibt es hier nicht mehr" /></Page>;
  return (
    <Page title={food.source === "own" ? "Lebensmittel bearbeiten" : "Werte korrigieren"} onBack={() => show(food.id)}>
      <OwnFoodForm key={food.id} initial={food} onCancel={() => show(food.id)} onSaved={(f) => { toast("Gespeichert"); show(f.id); }} />
      {food.source === "own" && (
        <Confirm title={`${food.name} löschen?`} text="Einträge im Tagebuch bleiben." action="Löschen" run={async () => { await deleteFood(food); navigate(`/add${search}`, { replace: true }); }}>
          {(ask) => <TextButton className="mt-2 text-destructive" onClick={ask}>Lebensmittel löschen</TextButton>}
        </Confirm>
      )}
    </Page>
  );
}
