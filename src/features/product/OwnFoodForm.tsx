import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Card, Choice, Field, Hint, NoticeEmpty, NumField, Page, TextButton, useBack } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { normalizeBarcode } from "@/lib/barcode";
import { db, newId, saveFood, type Food } from "@/lib/db";
import { MAIN_KEYS, metaOf, MICRO_KEYS, NUTRIENT_KEYS, type NutrientKey, type Nutrients } from "@/lib/nutrition";

const problemWith = (name: string, n: Nutrients, basis: "g" | "ml") => {
  if (!name.trim()) return "Bitte einen Namen eingeben";
  if (n.kcal === undefined) return "Bitte die Energie in kcal eingeben";
  if (n.kcal > 950) return "Mehr als 950 kcal je 100 sind nicht möglich. Hast du kJ statt kcal abgelesen?";
  const grams = (n.fat ?? 0) + (n.carbs ?? 0) + (n.protein ?? 0) + (n.fiber ?? 0) + (n.salt ?? 0);
  if (basis === "g" && grams > 105) return "Die Nährwerte ergeben zusammen mehr als 100 g. Prüfe, ob alle Werte je 100 g gelten.";
  if ((n.sugar ?? 0) > (n.carbs ?? Infinity)) return "Zucker ist Teil der Kohlenhydrate und kann nicht höher sein";
  if ((n.satFat ?? 0) > (n.fat ?? Infinity)) return "Gesättigte Fettsäuren sind Teil des Fetts und können nicht höher sein";
  return undefined;
};

export function OwnFoodForm({ initial, onSaved, onCancel }: { initial: Partial<Food>; onSaved: (f: Food) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial.name ?? "");
  const [brand, setBrand] = useState(initial.brand ?? "");
  const [barcode, setBarcode] = useState(initial.barcode ?? "");
  const [basis, setBasis] = useState<"g" | "ml">(initial.basis ?? "g");
  const [n, setN] = useState<Nutrients>(initial.per100 ?? {});
  const [serving, setServing] = useState(initial.servings?.[0]?.amount);
  const [error, setError] = useState<string>();
  const input = (k: NutrientKey) => <NumField key={k} label={metaOf(k).label} suffix={metaOf(k).unit} value={n[k]} onValue={(v) => setN((old) => ({ ...old, [k]: v }))} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcode.trim() ? normalizeBarcode(barcode) : undefined;
    const problem = barcode.trim() && !code ? "Die Barcode-Nummer stimmt nicht" : problemWith(name, n, basis);
    if (problem) return setError(problem);
    // Eine Korrektur wird als eigenes Lebensmittel gespeichert und hat beim Scannen Vorrang.
    const food: Food = {
      ...(initial.source === "own" ? (initial as Food) : {}),
      id: initial.source === "own" ? initial.id! : `own:${newId()}`,
      source: "own",
      name: name.trim(),
      brand: brand.trim() || undefined,
      barcode: code,
      basis,
      per100: Object.fromEntries(NUTRIENT_KEYS.filter((k) => n[k] !== undefined).map((k) => [k, n[k]])),
      servings: serving && serving > 0 ? [{ label: "Portion", amount: serving }] : [],
      updatedAt: Date.now(),
    };
    onSaved(await saveFood(food));
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card className="grid gap-3">
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Marke, optional" value={brand} onChange={(e) => setBrand(e.target.value)} />
        <Field label="Barcode, optional" inputMode="numeric" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
        <Choice<"g" | "ml"> label="Die Nährwerte gelten je" value={basis} onChange={setBasis} options={[{ value: "g", label: "100 g" }, { value: "ml", label: "100 ml" }]} />
        <NumField label="Portionsgröße, optional" suffix={basis} value={serving} onValue={setServing} />
      </Card>
      <Card className="grid gap-3">
        <h2 className="font-semibold">Nährwerte je 100 {basis}</h2>
        <Hint>Was nicht auf der Packung steht, einfach leer lassen</Hint>
        {MAIN_KEYS.map(input)}
        <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Vitamine und Mineralstoffe</summary><div className="grid gap-3">{MICRO_KEYS.map(input)}</div></details>
      </Card>
      {error && <Hint tone="warn">{error}</Hint>}
      <Button type="submit" className="h-12 text-base">Speichern</Button>
      <TextButton onClick={onCancel}>Abbrechen</TextButton>
    </form>
  );
}

export function OwnFoodPage() {
  const { id = "" } = useParams();
  const back = useBack();
  const navigate = useNavigate();
  const food = useLiveQuery(async () => (await db.foods.get(id)) ?? null, [id]);
  if (food === undefined) return null;
  if (food === null) return <Page title="Nicht gefunden" back="/"><NoticeEmpty title="Dieses Lebensmittel gibt es hier nicht mehr" /></Page>;
  return (
    <Page title={food.source === "own" ? "Lebensmittel bearbeiten" : "Werte korrigieren"} back="/">
      <OwnFoodForm key={food.id} initial={food} onCancel={back} onSaved={(f) => { toast("Gespeichert"); navigate(`/food/${encodeURIComponent(f.id)}`, { replace: true }); }} />
      {food.source === "own" && (
        <TextButton className="mt-2 text-destructive" onClick={() => {
          void db.foods.delete(food.id);
          toast(`${food.name} gelöscht`, { action: { label: "Rückgängig", onClick: () => void db.foods.put(food) } });
          navigate("/add", { replace: true });
        }}>Lebensmittel löschen</TextButton>
      )}
    </Page>
  );
}
