import type { Bridge } from "./bridge";
import Dexie, { type EntityTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import type { AiConfig } from "./ai";
import { todayISO, type ISODate } from "./dates";
import { goalFromTargets, PRESETS, targetRow, type DayType, type Goals, type Nutrients, type Portioned, type TargetRow } from "./nutrition";

export type SourceId = "own" | "off" | "usda" | "bls";
export const SOURCE_LABEL: Record<SourceId, string> = {
  own: "Eigenes Lebensmittel",
  off: "Open Food Facts",
  usda: "USDA FoodData Central",
  bls: "Bundeslebensmittelschlüssel",
};

export type Food = {
  id: string;
  source: SourceId;
  name: string;
  brand?: string;
  barcode?: string;
  basis: "g" | "ml";
  /** je 100 g bzw. 100 ml; fehlende Schlüssel = keine Angabe */
  per100: Nutrients;
  servings: { label: string; amount: number }[];
  image?: string;
  /** Volumenprozent, wenn die Quelle sie nennt */
  alcohol?: number;
  updatedAt: number;
  lastUsed?: number;
  lastAmount?: number;
  favorite?: 0 | 1;
  /** Kennung der eigenen Korrektur. Das Original erscheint dann nicht mehr in Listen. */
  replacedBy?: string;
};

export const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABEL: Record<Meal, string> = {
  breakfast: "Frühstück",
  lunch: "Mittagessen",
  dinner: "Abendessen",
  snack: "Snacks",
};
export const isMeal = (s: unknown): s is Meal => MEALS.includes(s as Meal);
export const mealByTime = (h = new Date().getHours()): Meal =>
  h >= 4 && h < 11 ? "breakfast" : h >= 11 && h < 15 ? "lunch" : h >= 17 && h < 22 ? "dinner" : "snack";

export type Unit = "g" | "ml" | "portion" | "quick";
export type Item = Portioned & { name: string; brand?: string; unit: Unit; foodId?: string; recipeId?: string; alcohol?: number; /** Bei Zutaten des Rezepts fehlen Kalorien, die Summe ist zu niedrig */ partial?: boolean };
/** Einträge tragen eine Kopie der Nährwerte, damit alte Tage unverändert bleiben. */
export type Entry = Item & { id: string; date: ISODate; meal: Meal; createdAt: number };
/** recipe = wird als Portion eingetragen, meal = trägt alle Zutaten einzeln ein */
export type Recipe = { id: string; kind: "recipe" | "meal"; name: string; portions: number; items: Item[]; updatedAt: number };
export type Activity = { id: string; date: ISODate; name: string; minutes?: number; kcal: number; createdAt: number; /** Aus einer FIT-Datei */ fit?: boolean };
/** Übertragene Einheiten unter 15 Minuten zählen mit, stehen aber nicht einzeln da. Von Hand Eingetragenes bleibt sichtbar. */
export const isShort = (a: Pick<Activity, "fit" | "minutes">) => !!a.fit && a.minutes !== undefined && a.minutes < 15;
export const BODY_KEYS = ["waist", "hip", "chest", "arm", "thigh"] as const;
export type BodyKey = (typeof BODY_KEYS)[number];
export type Measurement = { date: ISODate; weight?: number } & Partial<Record<BodyKey, number>>;
/** Gewählte Tagesart. Ohne Eintrag gilt der Pausetag. fit: Ziel aus hochgeladenem Training berechnen. */
export type Day = { date: ISODate; type?: DayType | "fit"; /** Nicht alles eingetragen: zählt nicht im Schnitt */ incomplete?: boolean };
export type Settings = {
  id: "me";
  goals: Goals;
  /** Erhöht eingetragener Sport das Ziel der Tagesart? */
  addActivity: boolean;
  /** Dieselbe Einstellung für Tage vor den Tagesarten, damit deren Budget gleich bleibt. */
  addActivityBefore?: boolean;
  /** Verbindung zu Pulswerk */
  bridge?: Bridge;
  usdaKey?: string;
  ai?: AiConfig;
  createdAt: number;
  lastBackup?: number;
};

export const db = new Dexie("tagwaage") as Dexie & {
  foods: EntityTable<Food, "id">;
  entries: EntityTable<Entry, "id">;
  recipes: EntityTable<Recipe, "id">;
  activities: EntityTable<Activity, "id">;
  measurements: EntityTable<Measurement, "date">;
  targets: EntityTable<TargetRow, "from">;
  settings: EntityTable<Settings, "id">;
  days: EntityTable<Day, "date">;
};
db.version(1).stores({
  foods: "id, barcode, lastUsed, favorite, source",
  entries: "id, date",
  recipes: "id, updatedAt",
  activities: "id, date",
  measurements: "date",
  targets: "from",
  settings: "id",
});

// Version 2: eigenes Ziel statt Profil. Tagebuch, Rezepte und Messungen bleiben unverändert.
db.version(2).upgrade(async (tx) => {
  const last = await tx.table<TargetRow>("targets").orderBy("from").last();
  await tx.table("settings").toCollection().modify((s) => {
    s.goal = goalFromTargets(last);
    delete s.profile;
    delete s.manualTargets;
  });
  await tx.table("foods").toCollection().modify((f) => {
    for (const k of ["nutriScore", "nova", "allergens", "traces", "additives", "ingredients"]) delete f[k];
  });
});

// Version 3: ein Ziel je Tagesart. Frühere Tage behalten ihr bisheriges Ziel.
db.version(3).stores({ days: "date" }).upgrade(async (tx) => {
  const had = await tx.table("settings").toCollection().modify((s) => {
    s.goals = PRESETS;
    s.addActivityBefore = s.addActivity;
    s.addActivity = false;
    delete s.goal;
  });
  if (had) await tx.table<TargetRow>("targets").put(targetRow(todayISO(), PRESETS)!);
});

/** crypto.randomUUID gibt es nur über HTTPS; der Ersatz hält lokale Tests im WLAN am Laufen. */
export const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Speichert ein Lebensmittel, ohne Favorit und Nutzungsverlauf zu verlieren. */
export async function saveFood(food: Food) {
  await db.transaction("rw", db.foods, async () => {
    const old = await db.foods.get(food.id);
    await db.foods.put({
      ...food,
      favorite: food.favorite ?? old?.favorite,
      lastUsed: food.lastUsed ?? old?.lastUsed,
      lastAmount: food.lastAmount ?? old?.lastAmount,
      replacedBy: food.replacedBy ?? old?.replacedBy,
    });
  });
  return food;
}

/** Speichert eine Korrektur als eigenes Lebensmittel und blendet das Original aus. */
export const correctFood = (food: Food, original: string) =>
  db.transaction("rw", db.foods, async () => {
    await db.foods.update(original, { replacedBy: food.id });
    return saveFood(food);
  });

/** Löscht ein eigenes Lebensmittel. Ein damit korrigiertes Original ist wieder zu sehen. Liefert, wie man es zurückholt. */
export const deleteFood = (food: Food) =>
  db.transaction("rw", db.foods, async () => {
    const originals = (await db.foods.filter((f) => f.replacedBy === food.id).toArray()).map((f) => f.id);
    await db.foods.delete(food.id);
    for (const id of originals) await db.foods.update(id, { replacedBy: undefined });
  });

export const foodItem = (food: Food, amount: number): Item => ({
  name: food.name,
  brand: food.brand,
  foodId: food.id,
  amount,
  unit: food.basis,
  base: food.per100,
  baseAmount: 100,
  ...(food.alcohol !== undefined && { alcohol: food.alcohol }),
});

/** Ändert einen Tag, ohne seine übrigen Angaben zu verlieren. */
export const setDay = (date: ISODate, change: Partial<Day>) =>
  db.transaction("rw", db.days, async () => void (await db.days.put({ ...(await db.days.get(date)), ...change, date })));

export async function addEntries(items: Item[], date: ISODate, meal: Meal) {
  const now = Date.now();
  const entries: Entry[] = items.map((item, i) => ({ ...item, id: newId(), date, meal, createdAt: now + i }));
  await db.transaction("rw", db.entries, db.foods, async () => {
    await db.entries.bulkAdd(entries);
    for (const e of entries)
      if (e.foodId) await db.foods.update(e.foodId, { lastUsed: now, lastAmount: e.amount });
  });
  return entries.map((e) => e.id);
}

/** undefined = lädt noch, null = noch keine Startwerte */
export const useSettings = () => useLiveQuery(async () => (await db.settings.get("me")) ?? null);
export const countsSport = (s: Settings, typed: boolean) => (typed ? s.addActivity : (s.addActivityBefore ?? s.addActivity));
export const useTargets = () => useLiveQuery(() => db.targets.orderBy("from").toArray());
export const latestWeight = async () =>
  (await db.measurements.orderBy("date").reverse().filter((m) => m.weight !== undefined).first())?.weight;
