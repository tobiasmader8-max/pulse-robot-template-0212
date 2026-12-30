import { z } from "zod";
import { isISODate } from "./dates";
import { db, BODY_KEYS, MEALS, MEAL_LABEL, type Entry } from "./db";
import { writeTargets } from "./goal";
import { clearRecipeDrafts } from "./recipe-draft";
import { DAY_TYPES, DEFAULT_GOAL, goalFromTargets, MAIN_KEYS, NUTRIENT_KEYS, NUTRIENTS, nutrientsOf, sameGoals, type DayType, type GoalConfig } from "./nutrition";

const pos = z.number().finite().nonnegative();
const date = z.string().refine(isISODate);
const nutrients = z.object(Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, pos.optional()])));
const item = {
  name: z.string(), brand: z.string().optional(), unit: z.enum(["g", "ml", "portion", "quick"]),
  foodId: z.string().optional(), recipeId: z.string().optional(), amount: pos, base: nutrients, baseAmount: z.number().positive(), alcohol: pos.optional(), partial: z.boolean().optional(),
};
const target = z.object({ kcal: z.number().positive(), protein: pos, carbs: pos, fat: pos });
const goal = z.object({
  kcal: z.number().positive(), mode: z.enum(["grams", "kg", "percent"]), proteinPerKg: pos, carbShare: pos.max(100),
  grams: z.object({ protein: pos, fat: pos }), pct: z.object({ protein: pos, carbs: pos, fat: pos }),
});
const perType = <T extends z.ZodTypeAny>(x: T) => z.object({ rest: x, light: x, climb: x, double: x } satisfies Record<DayType, T>);
const schema = z.object({
  app: z.literal("tagwaage"),
  version: z.literal(3),
  data: z.object({
    foods: z.array(z.object({
      id: z.string(), source: z.enum(["own", "off", "usda", "bls"]), name: z.string(), brand: z.string().optional(),
      barcode: z.string().optional(), basis: z.enum(["g", "ml"]), per100: nutrients,
      servings: z.array(z.object({ label: z.string(), amount: z.number().positive() })),
      image: z.string().startsWith("https://").optional(), updatedAt: pos, lastUsed: pos.optional(), lastAmount: pos.optional(), alcohol: pos.optional(),
      favorite: z.union([z.literal(0), z.literal(1)]).optional(), replacedBy: z.string().optional(),
    })),
    entries: z.array(z.object({ ...item, id: z.string(), date, meal: z.enum(MEALS), createdAt: pos })),
    recipes: z.array(z.object({
      id: z.string(), kind: z.enum(["recipe", "meal"]), name: z.string(), portions: z.number().positive(),
      items: z.array(z.object(item)), updatedAt: pos,
    })),
    activities: z.array(z.object({ id: z.string(), date, name: z.string(), minutes: pos.optional(), kcal: pos, createdAt: pos, fit: z.boolean().optional() })),
    measurements: z.array(z.object({
      date, weight: pos.optional(), ...Object.fromEntries(BODY_KEYS.map((k) => [k, pos.optional()])),
    })),
    targets: z.array(target.extend({ from: date, types: perType(target).optional() })).min(1),
    days: z.array(z.object({ date, type: z.enum([...DAY_TYPES, "fit"]).optional(), incomplete: z.boolean().optional() })),
    settings: z.array(z.object({
      id: z.literal("me"),
      goals: perType(goal),
      addActivity: z.boolean(), addActivityBefore: z.boolean().optional(), createdAt: pos, lastBackup: pos.optional(),
    })).length(1),
  }),
});

const TABLES = ["foods", "entries", "recipes", "activities", "measurements", "targets", "settings", "days"] as const;
const tables = () => TABLES.map((t) => db.table(t));

export async function exportJson() {
  const data = await db.transaction("r", tables(), async () => {
    const out: Record<string, unknown[]> = {};
    for (const t of TABLES) out[t] = await db.table(t).toArray();
    return out;
  });
  // Schlüssel sind Zugangsdaten und gehören nicht in eine Datei, die man weitergibt.
  data.settings = data.settings.map((s) => ({ ...(s as object), usdaKey: undefined, ai: undefined, bridge: undefined }));
  return JSON.stringify({ app: "tagwaage", version: 3, exportedAt: new Date().toISOString(), data });
}

/** Ältere Backups: Version 1 mit Profil statt Ziel, Version 2 mit einem Ziel für alle Tage. */
function upgrade(raw: unknown) {
  const old = z.object({
    app: z.literal("tagwaage"), version: z.union([z.literal(1), z.literal(2)]),
    data: z.object({
      targets: z.array(target.extend({ from: date })),
      settings: z.array(z.object({ goal: goal.partial({ grams: true }).optional(), addActivity: z.boolean() }).passthrough()),
    }).passthrough(),
  }).safeParse(raw);
  if (!old.success) return raw;
  const { data, app } = old.data;
  const last = [...data.targets].sort((a, b) => a.from.localeCompare(b.from)).pop();
  const settings = data.settings.map((s) => {
    const g: GoalConfig = s.goal ? { ...DEFAULT_GOAL, ...s.goal } : goalFromTargets(last);
    return { ...s, goals: sameGoals(g), addActivity: false, addActivityBefore: s.addActivity };
  });
  return { app, version: 3, data: { ...data, days: [], settings } };
}

export function parseBackup(text: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  const res = schema.safeParse(upgrade(raw));
  return res.success ? res.data.data : undefined;
}

/** Wann das Backup entstand, falls es das sagt. */
export function backupDate(text: string) {
  try {
    const at = new Date((JSON.parse(text) as { exportedAt?: string }).exportedAt ?? "");
    return Number.isNaN(at.getTime()) ? undefined : at;
  } catch {
    return undefined;
  }
}

/** Ersetzt alle Daten in einem Schritt; bei einem Fehler bleibt der alte Stand erhalten. */
export async function importBackup(data: NonNullable<ReturnType<typeof parseBackup>>) {
  await db.transaction("rw", tables(), async () => {
    const { usdaKey, ai, bridge } = (await db.settings.get("me")) ?? {};
    for (const t of TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkPut(data[t] as unknown[]);
    }
    if (usdaKey) await db.settings.update("me", { usdaKey });
    if (ai) await db.settings.update("me", { ai });
    // Was im Backup fehlt, holt die nächste Verbindung wieder.
    if (bridge) await db.settings.update("me", { bridge: { code: bridge.code, seen: {} } });
    // Ältere Backups kennen keine Tagesarten: ab heute anlegen.
    const goals = data.settings[0]?.goals;
    if (goals && !data.targets.some((t) => t.types)) await writeTargets(goals);
  });
}

export const wipe = async () => {
  await db.transaction("rw", tables(), async () => void (await Promise.all(tables().map((t) => t.clear()))));
  clearRecipeDrafts();
};

const cell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
/** Semikolon und Dezimalkomma, damit Excel und Numbers auf Deutsch es direkt lesen. */
export function toCsv(entries: Entry[]) {
  const head = ["Datum", "Mahlzeit", "Lebensmittel", "Marke", "Menge", "Einheit", ...MAIN_KEYS.map((k) => `${NUTRIENTS[k].label} (${NUTRIENTS[k].unit})`)];
  const dec = (n: number | undefined) => (n === undefined ? "" : String(Math.round(n * 100) / 100).replace(".", ","));
  const rows = entries.map((e) => {
    const n = nutrientsOf(e);
    return [e.date, MEAL_LABEL[e.meal], cell(e.name), cell(e.brand ?? ""), e.unit === "quick" ? "" : dec(e.amount),
      e.unit === "quick" ? "" : e.unit === "portion" ? "Portion" : e.unit, ...MAIN_KEYS.map((k) => dec(n[k]))].join(";");
  });
  return `\uFEFF${[head.join(";"), ...rows].join("\r\n")}`;
}
