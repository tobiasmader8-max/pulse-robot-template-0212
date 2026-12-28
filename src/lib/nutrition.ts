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

export type Sex = "f" | "m" | "x";
export type Goal = "lose" | "maintain" | "gain";
export type Profile = {
  sex: Sex;
  birthYear: number;
  height: number;
  /** Aktivitätsfaktor des Alltags, ohne Sport */
  activity: number;
  goal: Goal;
  /** kg pro Woche */
  pace: number;
  goalWeight?: number;
};
export type Targets = { kcal: number; protein: number; carbs: number; fat: number };

export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;
export const bmr = (p: Profile, kg: number, year: number) =>
  10 * kg + 6.25 * p.height - 5 * (year - p.birthYear) + { m: 5, f: -161, x: -78 }[p.sex];
export const minKcal = (sex: Sex) => (sex === "m" ? 1500 : 1200);

export function macrosFor(kcal: number, kg: number, goal: Goal): Omit<Targets, "kcal"> {
  const protein = Math.min((goal === "maintain" ? 1.2 : 1.6) * kg, (kcal * 0.3) / 4);
  const fat = (kcal * 0.3) / 9;
  return {
    protein: Math.round(protein),
    fat: Math.round(fat),
    carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)),
  };
}

/** Mifflin-St Jeor × Alltagsaktivität, 1 kg Körpergewicht ≈ 7700 kcal. */
export function calcTargets(p: Profile, kg: number, year = new Date().getFullYear()) {
  const adult = year - p.birthYear > 18;
  const goal = adult ? p.goal : "maintain";
  const need = bmr(p, kg, year) * p.activity;
  const shift = goal === "maintain" ? 0 : ((goal === "lose" ? -1 : 1) * p.pace * 7700) / 7;
  const wanted = Math.round((need + shift) / 10) * 10;
  const kcal = Math.max(wanted, minKcal(p.sex));
  return { targets: { kcal, ...macrosFor(kcal, kg, goal) }, need: Math.round(need), raised: kcal > wanted, adult };
}

export type TargetRow = Targets & { from: ISODate };
/** Ziel, das an diesem Tag galt. rows aufsteigend nach from. */
export function targetFor(rows: TargetRow[], date: ISODate): TargetRow | undefined {
  return [...rows].reverse().find((r) => r.from <= date) ?? rows[0];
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

/** Zieldatum aus der Steigung der letzten 28 Tage, oder undefined, wenn sich nichts Verlässliches sagen lässt. */
export function forecast(points: WeightPoint[], goalWeight: number, today: ISODate) {
  const recent = points.filter((p) => diffDays(today, p.date) <= 28);
  if (recent.length < 3 || diffDays(recent[recent.length - 1].date, recent[0].date) < 7) return undefined;
  const xs = recent.map((p) => diffDays(p.date, today));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = recent.reduce((a, p) => a + p.weight, 0) / xs.length;
  const slope =
    xs.reduce((a, x, i) => a + (x - mx) * (recent[i].weight - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const now = my - slope * mx;
  const days = (goalWeight - now) / slope;
  if (!Number.isFinite(days) || days <= 0 || days > 730) return { perWeek: slope * 7, date: undefined };
  return { perWeek: slope * 7, date: addDays(today, Math.ceil(days)) };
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
