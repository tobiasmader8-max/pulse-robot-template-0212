import { useWidth } from "@/components/use-width";
import { MEAL_LABEL, MEALS, type Meal } from "@/lib/db";
import { fmt } from "@/lib/nutrition";

/** Skala einer Küchenwaage: jede Mahlzeit legt ihr Stück auf, der Zeiger steht auf der Summe. */
export function DayScale({ meals, budget }: { meals: Record<Meal, number>; budget: number }) {
  const [ref, W] = useWidth<SVGSVGElement>();
  const eaten = MEALS.reduce((a, m) => a + meals[m], 0);
  const max = Math.ceil((Math.max(budget, eaten) * 1.08) / 250) * 250;
  const x = (v: number) => 8 + (v / max) * (W - 16);
  const small = max > 5000 ? 250 : max > 3000 ? 100 : 50;
  const big = max > 5000 ? 1000 : 500;
  // Zahlen stehen nur so dicht, dass sie sich nicht berühren.
  const labelled = [500, 1000, 2000].find((s) => s >= big && (s / max) * (W - 16) >= 38) ?? 2000;
  const ticks = Array.from({ length: Math.floor(max / small) + 1 }, (_, i) => i * small);
  let at = 0;
  const parts = MEALS.map((m) => {
    const start = at;
    at += meals[m];
    return { m, start, end: at };
  }).filter((p) => p.end > p.start);
  const needle = x(eaten), goal = x(budget);
  // Steht der Zeiger nah am Ziel, rückt das Wort zur Seite.
  const near = Math.abs(needle - goal) < 28;
  const word: { x: number; anchor: "start" | "middle" | "end" } = near
    ? needle <= goal && goal + 32 <= W ? { x: goal + 8, anchor: "start" } : { x: Math.min(goal, needle) - 10, anchor: "end" }
    : { x: goal, anchor: goal > W - 14 ? "end" : "middle" };
  return (
    <svg ref={ref} viewBox={`0 0 ${W} 92`} className="mt-4 w-full overflow-visible" role="img"
      aria-label={`${fmt(eaten)} von ${fmt(budget)} Kilokalorien. ${parts.map((p) => `${MEAL_LABEL[p.m]} ${fmt(p.end - p.start)}`).join(", ")}`}>
      <rect x={x(0)} y={16} width={W - 16} height={24} rx={4} className="fill-muted" />
      {parts.map((p, i) => (
        <rect key={p.m} x={x(p.start) + (i ? 1 : 0)} y={16} width={Math.max(1, x(p.end) - x(p.start) - (i ? 1 : 0) - (i < parts.length - 1 ? 1 : 0))} height={24} rx={3} style={{ fill: `var(--${p.m})` }} />
      ))}
      {ticks.map((t) => (
        <line key={t} x1={x(t)} x2={x(t)} y1={46} y2={t % big === 0 ? 60 : t % (big / 2) === 0 ? 55 : 51} className={t % big === 0 ? "stroke-foreground" : "stroke-muted-foreground"} strokeWidth={1} />
      ))}
      {ticks.filter((t) => t % labelled === 0).map((t) => (
        <text key={t} x={x(t)} y={76} textAnchor={t === 0 ? "start" : x(t) > W - 24 ? "end" : "middle"} className="fill-muted-foreground text-[12px]">{fmt(t)}</text>
      ))}
      <line x1={goal} x2={goal} y1={12} y2={60} className="stroke-foreground" strokeWidth={1.5} strokeDasharray="4 3" />
      <text x={word.x} y={9} textAnchor={word.anchor} className="fill-foreground text-[12px]">Ziel</text>
      <g className="fill-needle" style={{ transform: `translateX(${needle}px)` }}>
        <rect x={-1.25} y={12} width={2.5} height={50} rx={1} />
        <path d="M-6 6h12l-6 8z" />
      </g>
    </svg>
  );
}
