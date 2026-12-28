import { useLiveQuery } from "dexie-react-hooks";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { NoticeEmpty, Page, Section } from "@/components/kit";
import { db, type Recipe } from "@/lib/db";
import { fmt, perPortion } from "@/lib/nutrition";

export function RecipeRow({ recipe: r, query = "" }: { recipe: Recipe; query?: string }) {
  const kcal = perPortion(r.items, r.portions).kcal;
  return (
    <li className="border-b last:border-0">
      <Link to={`/recipes/${r.id}${query}`} className="flex min-h-16 items-center gap-3 rounded-lg py-2">
        <span className="min-w-0 flex-1"><span className="line-clamp-2">{r.name}</span><span className="text-sm text-muted-foreground">{r.items.length} {r.items.length === 1 ? "Zutat" : "Zutaten"}</span></span>
        <span className="text-right text-sm tabular-nums text-muted-foreground"><span className="font-medium text-foreground">{kcal === undefined ? "–" : fmt(kcal)}</span> kcal<br />{r.kind === "recipe" ? "je Portion" : "gesamt"}</span>
      </Link>
    </li>
  );
}
export const RecipeList = ({ items, query }: { items: Recipe[]; query?: string }) => (
  <ul className="rounded-2xl border bg-card px-4">{items.map((r) => <RecipeRow key={r.id} recipe={r} query={query} />)}</ul>
);

export default function RecipesPage() {
  const all = useLiveQuery(() => db.recipes.orderBy("updatedAt").reverse().toArray());
  if (!all) return null;
  const recipes = all.filter((r) => r.kind === "recipe"), meals = all.filter((r) => r.kind === "meal");
  return (
    <Page title="Rezepte" action={<Link to="/recipes/new/edit" aria-label="Neues Rezept" className="-mr-3 grid size-11 place-items-center rounded-lg"><Plus className="size-6" strokeWidth={1.5} /></Link>}>
      {all.length === 0 && <NoticeEmpty title="Noch keine Rezepte">Ein Rezept rechnet die Nährwerte pro Portion aus. Eine Mahlzeit merkt sich, was du oft zusammen isst.</NoticeEmpty>}
      {recipes.length > 0 && <Section title="Rezepte zum Kochen" className="mt-2"><RecipeList items={recipes} /></Section>}
      {meals.length > 0 && <Section title="Gespeicherte Mahlzeiten"><RecipeList items={meals} /></Section>}
    </Page>
  );
}
