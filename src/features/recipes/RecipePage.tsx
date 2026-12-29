import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Pencil } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Card, NoticeEmpty, NumField, Page, Section, TextButton, Total } from "@/components/kit";
import { coverage, NutritionTable } from "@/components/NutritionTable";
import { Button } from "@/components/ui/button";
import { MealChoice, useSlot } from "@/features/add/AddPage";
import { amountText } from "@/features/diary/DiaryPage";
import { logItems } from "@/features/add/log";
import { validAmount } from "@/features/product/FoodPage";
import { relativeDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { Confirm } from "@/components/Confirm";
import { writeDraft } from "@/lib/recipe-draft";
import { fmt, nutrientsOf, perPortion, sum } from "@/lib/nutrition";

export default function RecipePage() {
  const { id = "" } = useParams();
  const slot = useSlot();
  const navigate = useNavigate();
  const { state, search } = useLocation();
  const [saving, setSaving] = useState(false);
  const [portions, setPortions] = useState<number | undefined>(1);
  const r = useLiveQuery(async () => (await db.recipes.get(id)) ?? null, [id]);
  if (r === undefined) return null;
  if (r === null) return <Page title="Nicht gefunden" back="/recipes"><NoticeEmpty title="Dieses Rezept gibt es nicht mehr" /></Page>;
  const base = perPortion(r.items, r.portions);
  const ok = validAmount(portions);
  const missing = r.items.filter((i) => i.base.kcal === undefined).length;
  const from = { ...sum(r.items.map(nutrientsOf)), what: "Zutaten" };
  const add = async () => {
    if (!ok || saving) return;
    setSaving(true);
    const done = await logItems(r.kind === "recipe"
      ? [{ name: r.name, recipeId: r.id, unit: "portion", amount: portions, base, baseAmount: 1, ...((missing > 0 || r.items.some((i) => i.partial)) && { partial: true }) }]
      : r.items.map((i) => ({ ...i, amount: i.amount * portions })), slot, r.name);
    setSaving(false);
    if (!done) return;
    if (state?.from === "add") navigate(-1);
    else navigate(slot.home, { replace: true });
  };
  return (
    <Page title={r.name} subtitle={r.kind === "recipe" ? `Ergibt ${fmt(r.portions, 1)} ${r.portions === 1 ? "Portion" : "Portionen"}` : "Mahlzeit"} back="/recipes" action={<Link to={`/recipes/${id}/edit${search}`} state={state} aria-label="Bearbeiten" className="grid size-11 place-items-center rounded-lg"><Pencil className="size-5" strokeWidth={1.5} /></Link>}>
      <Card className="grid gap-4">
        <Total kcal={ok && base.kcal !== undefined ? base.kcal * portions : undefined} detail={coverage(from.known.kcal, from.count, "Zutaten")} />
        {missing > 0 && <p className="text-sm">{missing === 1 ? "Eine Zutat hat" : `${missing} Zutaten haben`} keine Kalorienangabe und {missing === 1 ? "fehlt" : "fehlen"} in der Summe</p>}
        <NumField label={r.kind === "recipe" ? "Portionen" : "Wie oft"} suffix="×" max={10_000} value={portions} onValue={setPortions} />
        <MealChoice value={slot.meal} onChange={slot.setMeal} />
        <Button className="h-12 text-base" disabled={!ok || saving || r.items.length === 0} onClick={add}>{slot.date === slot.today ? "Eintragen" : `Eintragen: ${relativeDay(slot.date, slot.today)}`}</Button>
      </Card>
      <Section title="Zutaten" action={<span className="text-sm text-muted-foreground">kcal</span>}>
        <ul className="rounded-2xl border bg-card px-4">
          {r.items.map((i, n) => <li key={n} className="flex min-h-14 items-center gap-3 border-b py-2 last:border-0"><span className="min-w-0 flex-1">{i.name}<span className="block text-sm text-muted-foreground">{amountText(i)}</span></span><span className="tabular-nums">{i.base.kcal === undefined ? "–" : fmt(nutrientsOf(i).kcal!)}</span></li>)}
        </ul>
      </Section>
      <Section title="Nährwerte"><NutritionTable base={base} from={from} baseLabel={r.kind === "recipe" ? "je Portion" : "gesamt"} /></Section>
      <Confirm title={`${r.name} löschen?`} text="Einträge im Tagebuch bleiben." action="Löschen" run={async () => {
        await db.recipes.delete(r.id);
        writeDraft(r.id, true, undefined);
        navigate("/recipes", { replace: true });
      }}>
        {(ask) => <TextButton className="mt-2 text-destructive" onClick={ask}>{r.kind === "recipe" ? "Rezept löschen" : "Mahlzeit löschen"}</TextButton>}
      </Confirm>
    </Page>
  );
}
