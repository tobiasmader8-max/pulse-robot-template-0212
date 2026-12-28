import { addDays, diffDays, type ISODate } from "./dates";

type Meta = { label: string; unit: "kcal" | "g" | "mg" | "µg"; group: "main" | "micro"; indent?: boolean; ref: number };

/** Referenzwerte (ref) nach EU-Verordnung 1169/2011, Ballaststoffe nach DGE. */
export const NUTRIENTS = {
  kcal: { label: "Energie", unit: "kcal", group: "main", ref: 2000 },
  fat: { label: "Fett", unit: "g", group: "main", ref: 70 },
  satFat: { label: "davon gesättigt", unit: "g", group: "main", indent: true, ref: 20 },
  carbs: { label: "Kohlenhydrate", unit: "g", group: "main", ref: 260 },
  sugar: { label: "davon Zucker", unit: "g", group: "main", indent: true, ref: 90 },
  fiber: { label: "Ballaststoffe", unit: "g", group: "main", ref: 30 },
  protein: { label: "Eiweiß", unit: "g", group: "main", ref: 50 },
  salt: { label: "Salz", unit: "g", group: "main", ref: 6 },
  vitA: { label: "Vitamin A", unit: "µg", group: "micro", ref: 800 },
  vitB1: { label: "Vitamin B1", unit: "mg", group: "micro", ref: 1.1 },
  vitB2: { label: "Vitamin B2", unit: "mg", group: "micro", ref: 1.4 },
  vitB3: { label: "Niacin", unit: "mg", group: "micro", ref: 16 },
  vitB6: { label: "Vitamin B6", unit: "mg", group: "micro", ref: 1.4 },
  vitB9: { label: "Folsäure", unit: "µg", group: "micro", ref: 200 },
  vitB12: { label: "Vitamin B12", unit: "µg", group: "micro", ref: 2.5 },
  vitC: { label: "Vitamin C", unit: "mg", group: "micro", ref: 80 },
  vitD: { label: "Vitamin D", unit: "µg", group: "micro", ref: 5 },
  vitE: { label: "Vitamin E", unit: "mg", group: "micro", ref: 12 },
  vitK: { label: "Vitamin K", unit: "µg", group: "micro", ref: 75 },
  calcium: { label: "Calcium", unit: "mg", group: "micro", ref: 800 },
  iron: { label: "Eisen", unit: "mg", group: "micro", ref: 14 },
  magnesium: { label: "Magnesium", unit: "mg", group: "micro", ref: 375 },
  potassium: { label: "Kalium", unit: "mg", group: "micro", ref: 2000 },
  zinc: { label: "Zink", unit: "mg", group: "micro", ref: 10 },
  iodine: { label: "Jod", unit: "µg", group: "micro", ref: 150 },
  selenium: { label: "Selen", unit: "µg", group: "micro", ref: 55 },
  phosphorus: { label: "Phosphor", unit: "mg", group: "micro", ref: 700 },
} as const satisfies Record<string, Meta>;

export type NutrientKey = keyof typeof NUTRIENTS;
export type Nutrients = Partial<Record<NutrientKey, number>>;
export const NUTRIENT_KEYS = Object.keys(NUTRIENTS) as NutrientKey[];
export const MAIN_KEYS = NUTRIENT_KEYS.filter((k) => NUTRIENTS[k].group === "main");
export const MICRO_KEYS = NUTRIENT_KEYS.filter((k) => NUTRIENTS[k].group === "micro");
export const metaOf = (k: NutrientKey): Meta => NUTRIENTS[k];

export const scale = (n: Nutrients, factor: number): Nutrients =>
  Object.fromEntries(Object.entries(n).map(([k, v]) => [k, (v as number) * factor]));

/** Summe plus Anzahl der Posten mit Angabe. Fehlende Werte werden nie als 0 gezählt. */
export function sum(items: Nutrients[]) {
  const total: Nutrients = {};
  const known: Partial<Record<NutrientKey, number>> = {};
  for (const item of items)
    for (const k of NUTRIENT_KEYS) {
      const v = item[k];
      if (v === undefined) continue;
      total[k] = (total[k] ?? 0) + v;
      known[k] = (known[k] ?? 0) + 1;
    }
  return { total, known, count: items.length };
}

/** Menge bezogen auf base (z. B. Werte je 100 g, baseAmount = 100). */
export type Portioned = { amount: number; base: Nutrients; baseAmount: number };
export const nutrientsOf = (p: Portioned) => scale(p.base, p.amount / p.baseAmount);
export const perPortion = (items: Portioned[], portions: number) =>
  scale(sum(items.map(nutrientsOf)).total, 1 / Math.max(portions, 0.01));

export type Targets = { kcal: number; protein: number; carbs: number; fat: number };
export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

export type GoalConfig = {
  kcal: number;
  /** grams: Eiweiß und Fett fest, Kohlenhydrate füllen auf. kg: Eiweiß nach Körpergewicht, Rest nach carbShare. percent: alle drei nach pct. */
  mode: "grams" | "kg" | "percent";
  grams: { protein: number; fat: number };
  proteinPerKg: number;
  /** Anteil der Kohlenhydrate an den Kalorien, die nach dem Eiweiß übrig sind; der Rest ist Fett. In Prozent. */
  carbShare: number;
  /** Prozent der Gesamtkalorien, zusammen 100 */
  pct: { protein: number; carbs: number; fat: number };
};
export const DEFAULT_GOAL: GoalConfig = { kcal: 2000, mode: "percent", grams: { protein: 120, fat: 85 }, proteinPerKg: 2, carbShare: 60, pct: { protein: 30, carbs: 40, fat: 30 } };

/** Tagesmengen in Gramm, oder undefined, wenn das Gewicht fehlt oder die festen Mengen das Ziel übersteigen. */
export function targetsFrom(goal: GoalConfig, kg?: number): Targets | undefined {
  const { kcal, pct } = goal;
  let share = { protein: (kcal * pct.protein) / 100, carbs: (kcal * pct.carbs) / 100, fat: (kcal * pct.fat) / 100 };
  if (goal.mode === "grams") {
    const protein = goal.grams.protein * KCAL_PER_G.protein, fat = goal.grams.fat * KCAL_PER_G.fat;
    share = { protein, fat, carbs: kcal - protein - fat };
    if (share.carbs < 0) return undefined;
  } else if (goal.mode === "kg") {
    if (!kg) return undefined;
    const protein = goal.proteinPerKg * kg * KCAL_PER_G.protein;
    const rest = kcal - protein;
    if (rest < 0) return undefined;
    share = { protein, carbs: (rest * goal.carbShare) / 100, fat: (rest * (100 - goal.carbShare)) / 100 };
  }
  return {
    kcal,
    protein: Math.round(share.protein / KCAL_PER_G.protein),
    carbs: Math.round(share.carbs / KCAL_PER_G.carbs),
    fat: Math.round(share.fat / KCAL_PER_G.fat),
  };
}

export const DAY_TYPES = ["rest", "light", "climb", "double"] as const;
export type DayType = (typeof DAY_TYPES)[number];
export const DAY_LABEL: Record<DayType, string> = { rest: "Pausetag", light: "Leichter Tag oder Zone 2", climb: "Klettertraining 1x", double: "Doppeltraining" };
export const DAY_SHORT: Record<DayType, string> = { rest: "Pause", light: "Leicht", climb: "Klettern", double: "Doppelt" };
export type Goals = Record<DayType, GoalConfig>;
/** Startwerte: 120 g Eiweiß und 85 g Fett, dazu 300, 330, 365 und 435 g Kohlenhydrate. */
const preset = (kcal: number): GoalConfig => ({ ...DEFAULT_GOAL, mode: "grams", kcal });
export const PRESETS: Goals = { rest: preset(2445), light: preset(2565), climb: preset(2705), double: preset(2985) };
export const sameGoals = (g: GoalConfig): Goals => ({ rest: g, light: g, climb: g, double: g });

/** Ziele aller Tagesarten ab einem Datum. Ist eine gerade nicht berechenbar, bleibt ihr alter Wert. */
export function targetRow(from: ISODate, goals: Goals, kg?: number, old?: Record<DayType, Targets>): TargetRow | undefined {
  const types: Partial<Record<DayType, Targets>> = {};
  for (const t of DAY_TYPES) {
    const x = targetsFrom(goals[t], kg) ?? old?.[t];
    if (!x) return undefined;
    types[t] = { kcal: x.kcal, protein: x.protein, carbs: x.carbs, fat: x.fat };
  }
  return { from, ...types.rest!, types: types as Record<DayType, Targets> };
}

/** Übernimmt ein Ziel aus Version 1, das nur aus Kalorien und Gramm bestand. */
export function goalFromTargets(t?: Targets): GoalConfig {
  const energy = t ? t.protein * 4 + t.carbs * 4 + t.fat * 9 : 0;
  if (!t || energy <= 0) return { ...DEFAULT_GOAL, kcal: t?.kcal ?? DEFAULT_GOAL.kcal };
  const protein = Math.round((t.protein * 400) / energy);
  const fat = Math.min(100 - protein, Math.round((t.fat * 900) / energy));
  return { ...DEFAULT_GOAL, kcal: t.kcal, pct: { protein, fat, carbs: 100 - protein - fat } };
}

/** types fehlt bei Tagen vor der Einführung der Tagesarten; dann gilt ein Ziel für alle. */
export type TargetRow = Targets & { from: ISODate; types?: Record<DayType, Targets> };
/** Ziel, das an diesem Tag galt, ohne gewählte Tagesart das für den Pausetag. rows aufsteigend nach from. */
export function targetFor(rows: TargetRow[], date: ISODate, type: DayType = "rest"): (Targets & { typed: boolean }) | undefined {
  const row = [...rows].reverse().find((r) => r.from <= date) ?? rows[0];
  return row && { ...(row.types?.[type] ?? row), typed: !!row.types };
}

/** Netto-Verbrauch: der Ruheanteil (1 MET) steckt schon im Tagesbedarf. */
export const activityKcal = (met: number, kg: number, minutes: number) =>
  Math.round(((met - 1) * kg * minutes) / 60);

/** Tage in Folge. Ein noch leerer heutiger Tag bricht die Serie nicht. */
export function streak(dates: Set<ISODate>, today: ISODate) {
  let day = dates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (dates.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export type WeightPoint = { date: ISODate; weight: number };
/** Geglättetes Gewicht; längere Lücken geben der neuen Messung mehr Gewicht. */
export function weightTrend(points: WeightPoint[]) {
  let trend = 0;
  return points.map((p, i) => {
    if (i === 0) trend = p.weight;
    else trend += (p.weight - trend) * (1 - 0.88 ** Math.max(1, diffDays(p.date, points[i - 1].date)));
    return { ...p, trend };
  });
}

const nf = (d: number) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: d });
const nf0 = nf(0), nf1 = nf(1), nf2 = nf(2);
export const fmt = (n: number, digits: 0 | 1 | 2 = 0) => {
  const s = (digits === 0 ? nf0 : digits === 1 ? nf1 : nf2).format(n);
  return s === "-0" ? "0" : s;
};
export const fmtNutrient = (k: NutrientKey, v: number | undefined) =>
  v === undefined
    ? "keine Angabe"
    : `${k === "kcal" ? fmt(v) : fmt(v, v < 1 || k === "salt" ? 2 : 1)} ${NUTRIENTS[k].unit}`;

/** Liest "1,5" und "1.5". Leer oder ungültig ergibt undefined. */
export function parseNum(s: string): number | undefined {
  const t = s.trim().replace(",", ".");
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : undefined;
}
