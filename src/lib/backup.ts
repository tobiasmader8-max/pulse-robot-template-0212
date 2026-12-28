import { z } from "zod";
import { isISODate } from "./dates";
import { db, BODY_KEYS, MEALS, MEAL_LABEL, type Entry } from "./db";
import { goalFromTargets, MAIN_KEYS, NUTRIENT_KEYS, NUTRIENTS, nutrientsOf } from "./nutrition";

const pos = z.number().finite().nonnegative();
const date = z.string().refine(isISODate);
const nutrients = z.object(Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, pos.optional()])));
const item = {
  name: z.string(), brand: z.string().optional(), unit: z.enum(["g", "ml", "portion", "quick"]),
  foodId: z.string().optional(), recipeId: z.string().optional(), amount: pos, base: nutrients, baseAmount: z.number().positive(),
};
const schema = z.object({
  app: z.literal("tagwaage"),
  version: z.literal(2),
  data: z.object({
    foods: z.array(z.object({
      id: z.string(), source: z.enum(["own", "off", "usda", "bls"]), name: z.string(), brand: z.string().optional(),
      barcode: z.string().optional(), basis: z.enum(["g", "ml"]), per100: nutrients,
      servings: z.array(z.object({ label: z.string(), amount: z.number().positive() })),
      image: z.string().startsWith("https://").optional(), updatedAt: pos, lastUsed: pos.optional(), lastAmount: pos.optional(),
      favorite: z.union([z.literal(0), z.literal(1)]).optional(),
    })),
    entries: z.array(z.object({ ...item, id: z.string(), date, meal: z.enum(MEALS), createdAt: pos })),
    recipes: z.array(z.object({
      id: z.string(), kind: z.enum(["recipe", "meal"]), name: z.string(), portions: z.number().positive(),
      items: z.array(z.object(item)), updatedAt: pos,
    })),
    activities: z.array(z.object({ id: z.string(), date, name: z.string(), minutes: pos.optional(), kcal: pos, createdAt: pos })),
    measurements: z.array(z.object({
      date, weight: pos.optional(), ...Object.fromEntries(BODY_KEYS.map((k) => [k, pos.optional()])),
    })),
    targets: z.array(z.object({ from: date, kcal: z.number().positive(), protein: pos, carbs: pos, fat: pos })).min(1),
    settings: z.array(z.object({
      id: z.literal("me"),
      goal: z.object({
        kcal: z.number().positive(), mode: z.enum(["kg", "percent"]), proteinPerKg: pos, carbShare: pos.max(100),
        pct: z.object({ protein: pos, carbs: pos, fat: pos }),
      }),
      addActivity: z.boolean(), createdAt: pos, lastBackup: pos.optional(),
    })).length(1),
  }),
});

const TABLES = ["foods", "entries", "recipes", "activities", "measurements", "targets", "settings"] as const;
const tables = () => TABLES.map((t) => db.table(t));

export async function exportJson() {
  const data = await db.transaction("r", tables(), async () => {
    const out: Record<string, unknown[]> = {};
    for (const t of TABLES) out[t] = await db.table(t).toArray();
    return out;
  });
  // Schlüssel sind Zugangsdaten und gehören nicht in eine Datei, die man weitergibt.
  data.settings = data.settings.map((s) => ({ ...(s as object), usdaKey: undefined, ai: undefined }));
  return JSON.stringify({ app: "tagwaage", version: 2, exportedAt: new Date().toISOString(), data });
}

/** Backups der ersten Version enthielten ein Profil statt eines Ziels. */
function upgrade(raw: unknown) {
  const old = z.object({
    app: z.literal("tagwaage"), version: z.literal(1),
    data: z.object({
      targets: z.array(z.object({ from: date, kcal: pos, protein: pos, carbs: pos, fat: pos })),
      settings: z.array(z.object({}).passthrough()),
    }).passthrough(),
  }).safeParse(raw);
  if (!old.success) return raw;
  const { data, app } = old.data;
  const last = [...data.targets].sort((a, b) => a.from.localeCompare(b.from)).pop();
  return { app, version: 2, data: { ...data, settings: data.settings.map((s) => ({ ...s, goal: goalFromTargets(last) })) } };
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

/** Ersetzt alle Daten in einem Schritt; bei einem Fehler bleibt der alte Stand erhalten. */
export async function importBackup(data: NonNullable<ReturnType<typeof parseBackup>>) {
  await db.transaction("rw", tables(), async () => {
    const { usdaKey, ai } = (await db.settings.get("me")) ?? {};
    for (const t of TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkPut(data[t] as unknown[]);
    }
    if (usdaKey) await db.settings.update("me", { usdaKey });
    if (ai) await db.settings.update("me", { ai });
  });
}

export const wipe = () => db.transaction("rw", tables(), async () => void (await Promise.all(tables().map((t) => t.clear()))));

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
