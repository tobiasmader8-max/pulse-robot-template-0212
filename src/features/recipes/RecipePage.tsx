import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Pencil } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Card, NoticeEmpty, NumField, Page, Section, TextButton, Total } from "@/components/kit";
import { NutritionTable } from "@/components/NutritionTable";
import { Button } from "@/components/ui/button";
import { MealChoice, useSlot } from "@/features/add/AddPage";
import { amountText } from "@/features/diary/DiaryPage";
import { validAmount } from "@/features/product/FoodPage";
import { addEntries, db } from "@/lib/db";
import { fmt, nutrientsOf, perPortion } from "@/lib/nutrition";

export default function RecipePage() {
  const { id = "" } = useParams();
  const slot = useSlot();
  const navigate = useNavigate();
  const [portions, setPortions] = useState<number | undefined>(1);
  const r = useLiveQuery(async () => (await db.recipes.get(id)) ?? null, [id]);
  if (r === undefined) return null;
  if (r === null) return <Page title="Nicht gefunden" back="/recipes"><NoticeEmpty title="Dieses Rezept gibt es nicht mehr" /></Page>;
  const base = perPortion(r.items, r.portions);
  const ok = validAmount(portions);
  const missing = r.items.filter((i) => i.base.kcal === undefined).length;
  const add = async () => {
    if (!ok) return;
    await addEntries(r.kind === "recipe"
      ? [{ name: r.name, recipeId: r.id, unit: "portion", amount: portions, base, baseAmount: 1 }]
      : r.items.map((i) => ({ ...i, amount: i.amount * portions })), slot.date, slot.meal);
    toast(`${r.name} eingetragen`);
    navigate(slot.home);
  };
  return (
    <Page title={r.name} subtitle={r.kind === "recipe" ? `Ergibt ${fmt(r.portions, 1)} ${r.portions === 1 ? "Portion" : "Portionen"}` : "Mahlzeit"} back="/recipes" action={<Link to={`/recipes/${id}/edit`} aria-label="Bearbeiten" className="grid size-11 place-items-center rounded-lg"><Pencil className="size-5" strokeWidth={1.5} /></Link>}>
      <Card className="grid gap-4">
        <Total kcal={ok && base.kcal !== undefined ? base.kcal * portions : undefined} />
        {missing > 0 && <p className="text-sm">{missing === 1 ? "Eine Zutat hat" : `${missing} Zutaten haben`} keine Kalorienangabe</p>}
        <NumField label={r.kind === "recipe" ? "Portionen" : "Wie oft"} suffix="×" value={portions} onValue={setPortions} />
        <MealChoice value={slot.meal} onChange={slot.setMeal} />
        <Button className="h-12 text-base" disabled={!ok || r.items.length === 0} onClick={add}>Eintragen</Button>
      </Card>
      <Section title="Zutaten" action={<span className="text-sm text-muted-foreground">kcal</span>}>
        <ul className="rounded-2xl border bg-card px-4">
          {r.items.map((i, n) => <li key={n} className="flex min-h-14 items-center gap-3 border-b py-2 last:border-0"><span className="min-w-0 flex-1">{i.name}<span className="block text-sm text-muted-foreground">{amountText(i)}</span></span><span className="tabular-nums">{i.base.kcal === undefined ? "–" : fmt(nutrientsOf(i).kcal!)}</span></li>)}
        </ul>
      </Section>
      <Section title="Nährwerte"><NutritionTable base={base} baseLabel={r.kind === "recipe" ? "je Portion" : "gesamt"} /></Section>
      <TextButton className="mt-2 text-destructive" onClick={() => {
        void db.recipes.delete(r.id);
        toast(`${r.name} gelöscht`, { action: { label: "Rückgängig", onClick: () => void db.recipes.put(r) } });
        navigate("/recipes", { replace: true });
      }}>{r.kind === "recipe" ? "Rezept löschen" : "Mahlzeit löschen"}</TextButton>
    </Page>
  );
}
