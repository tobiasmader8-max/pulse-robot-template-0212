import { Card } from "@/components/kit";
import type { Food } from "@/lib/db";
import { cn } from "@/lib/utils";

const COLORS = { a: "#00803d", b: "#86bc2b", c: "#ffcc00", d: "#ef7d00", e: "#e63312" } as const;
const NOVA = ["", "Unverarbeitet oder wenig verarbeitet", "Verarbeitete Küchenzutat", "Verarbeitetes Lebensmittel", "Hochverarbeitet"];

const Row = ({ label, items, none }: { label: string; items?: string[]; none: string }) => (
  <div className="border-t py-3">
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd>{items === undefined ? "keine Angabe" : items.length ? items.join(", ") : none}</dd>
  </div>
);

export function Rating({ food }: { food: Food }) {
  if (food.source !== "off") return null;
  return (
    <Card className="pb-1">
      <h2 className="mb-3 font-semibold">Bewertung</h2>
      <dl>
        <div className="flex items-center justify-between gap-3 pb-3">
          <dt className="text-sm text-muted-foreground">Nutri-Score</dt>
          <dd>
            {food.nutriScore ? (
              <span role="img" aria-label={`Nutri-Score ${food.nutriScore.toUpperCase()}`} className="flex items-center gap-0.5">
                {(["a", "b", "c", "d", "e"] as const).map((s) => {
                  const on = s === food.nutriScore;
                  return <span key={s} aria-hidden style={on ? { background: COLORS[s], color: s === "a" || s === "e" ? "#fff" : "#171717" } : undefined}
                    className={cn("grid place-items-center rounded-md uppercase", on ? "size-9 text-lg font-semibold" : "size-7 bg-muted text-sm text-muted-foreground")}>{s}</span>;
                })}
              </span>
            ) : "keine Angabe"}
          </dd>
        </div>
        <div className="border-t py-3"><dt className="text-sm text-muted-foreground">Verarbeitung (NOVA)</dt><dd>{food.nova ? `Stufe ${food.nova} von 4: ${NOVA[food.nova]}` : "keine Angabe"}</dd></div>
        <Row label="Allergene" items={food.allergens} none="Keine erfasst" />
        {food.traces && <Row label="Kann Spuren enthalten von" items={food.traces} none="" />}
        <Row label="Zusatzstoffe" items={food.additives} none="Keine erfasst" />
      </dl>
      {food.ingredients && <details className="border-t"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Zutaten</summary><p className="pb-3 text-sm leading-6">{food.ingredients.replace(/_/g, "")}</p></details>}
      <p className="border-t py-3 text-sm text-muted-foreground">Die Angaben tragen Freiwillige ein. Bei einer Allergie gilt immer die Packung.</p>
    </Card>
  );
}
