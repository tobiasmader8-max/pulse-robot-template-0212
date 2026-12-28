import type { Food } from "../db";
import type { NutrientKey, Nutrients } from "../nutrition";
import { getJson, num, SourceError } from "./http";

const BASE = "https://world.openfoodfacts.org";
const FIELDS = [
  "code", "product_name", "product_name_de", "generic_name_de", "brands", "nutriments", "nutrition_data_per",
  "serving_size", "serving_quantity", "serving_quantity_unit", "product_quantity", "product_quantity_unit",
  "nutriscore_grade", "nova_group", "allergens_tags", "traces_tags", "additives_tags",
  "ingredients_text_de", "ingredients_text", "image_front_small_url",
].join(",");

/** Open Food Facts liefert alle *_100g-Werte in Gramm; Faktor rechnet in unsere Einheit um. */
const MAP: [NutrientKey, string, number][] = [
  ["protein", "proteins", 1], ["carbs", "carbohydrates", 1], ["sugar", "sugars", 1], ["fat", "fat", 1],
  ["satFat", "saturated-fat", 1], ["fiber", "fiber", 1], ["salt", "salt", 1],
  ["vitA", "vitamin-a", 1e6], ["vitB1", "vitamin-b1", 1e3], ["vitB2", "vitamin-b2", 1e3], ["vitB3", "vitamin-pp", 1e3],
  ["vitB6", "vitamin-b6", 1e3], ["vitB9", "vitamin-b9", 1e6], ["vitB12", "vitamin-b12", 1e6], ["vitC", "vitamin-c", 1e3],
  ["vitD", "vitamin-d", 1e6], ["vitE", "vitamin-e", 1e3], ["vitK", "vitamin-k", 1e6], ["calcium", "calcium", 1e3],
  ["iron", "iron", 1e3], ["magnesium", "magnesium", 1e3], ["potassium", "potassium", 1e3], ["zinc", "zinc", 1e3],
  ["iodine", "iodine", 1e6], ["selenium", "selenium", 1e6], ["phosphorus", "phosphorus", 1e3],
];

const ALLERGENS: Record<string, string> = {
  gluten: "Gluten", milk: "Milch", eggs: "Ei", nuts: "Schalenfrüchte", peanuts: "Erdnüsse", soybeans: "Soja",
  fish: "Fisch", crustaceans: "Krebstiere", molluscs: "Weichtiere", celery: "Sellerie", mustard: "Senf",
  "sesame-seeds": "Sesam", "sulphur-dioxide-and-sulphites": "Sulfite", lupin: "Lupine",
};
/** Tags wie "en:milk". Manche Produkte haben mehrere davon samt Steuerzeichen in einem einzigen Tag. */
const names = (tags: unknown) => {
  if (!Array.isArray(tags)) return undefined;
  const keys = tags.flatMap((t) => String(t).split(/[\p{Cc}\s,]+/u)).map((t) => t.replace(/^(?:[a-z]{2}:)+/, ""));
  return [...new Set(keys.filter(Boolean).map((k) => ALLERGENS[k] ?? k.replace(/-/g, " ")))];
};

const text = (v: unknown) => {
  const s = Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v : "";
  return s.trim() || undefined;
};

/** Die Suche liefert Marken teils als Kennung wie "xx:k-classic". */
const brand = (v: unknown) => text(Array.isArray(v) ? v.map((b) => String(b).replace(/^[a-z]{2}:/, "")) : v);

type Raw = Record<string, unknown>;
export function parseOff(p: Raw): Food | undefined {
  const code = text(p.code);
  const name = text(p.product_name_de) ?? text(p.product_name) ?? text(p.generic_name_de);
  if (!code || !name) return undefined;
  const raw = (p.nutriments ?? {}) as Raw;
  const per100: Nutrients = {};
  const kj = num(raw["energy-kj_100g"]) ?? num(raw["energy_100g"]);
  const kcal = num(raw["energy-kcal_100g"]) ?? (kj === undefined ? undefined : kj / 4.184);
  if (kcal !== undefined) per100.kcal = kcal;
  for (const [key, field, factor] of MAP) {
    const v = num(raw[`${field}_100g`]);
    if (v !== undefined) per100[key] = v * factor;
  }
  const sodium = num(raw["sodium_100g"]);
  if (per100.salt === undefined && sodium !== undefined) per100.salt = sodium * 2.5;

  const basis = p.product_quantity_unit === "ml" || p.serving_quantity_unit === "ml" ? "ml" : "g";
  const servings: Food["servings"] = [];
  const serving = num(p.serving_quantity);
  if (serving) servings.push({ label: "Portion", amount: serving });
  const pack = num(p.product_quantity);
  if (pack && pack !== serving && pack <= 3000) servings.push({ label: "Packung", amount: pack });

  const score = String(p.nutriscore_grade ?? "");
  const nova = Number(p.nova_group);
  const allergens = names(p.allergens_tags);
  const traces = names(p.traces_tags);
  const additives = Array.isArray(p.additives_tags)
    ? p.additives_tags.map((t) => String(t).replace(/^[a-z]{2}:/, "").toUpperCase().replace(/^E(\d+)([A-Z]*)$/, (_, n, s) => `E ${n}${s.toLowerCase()}`))
    : undefined;
  const ingredients = text(p.ingredients_text_de) ?? text(p.ingredients_text);
  const image = text(p.image_front_small_url);
  return {
    id: `off:${code}`,
    source: "off",
    name,
    brand: brand(p.brands),
    barcode: code,
    basis,
    per100,
    servings,
    image: image?.startsWith("https://") ? image : undefined,
    nutriScore: /^[a-e]$/.test(score) ? (score as Food["nutriScore"]) : undefined,
    nova: nova >= 1 && nova <= 4 ? (nova as Food["nova"]) : undefined,
    // Leere Liste ohne Zutatenverzeichnis heißt "nicht erfasst", nicht "enthält nichts".
    allergens: allergens?.length || ingredients ? allergens : undefined,
    traces: traces?.length ? traces : undefined,
    additives: additives?.length || ingredients ? additives : undefined,
    ingredients,
    updatedAt: Date.now(),
  };
}

export async function offByBarcode(code: string, signal?: AbortSignal) {
  try {
    const res = await getJson<{ product?: Raw }>(`${BASE}/api/v2/product/${code}.json?fields=${FIELDS}&lc=de`, signal);
    return res.product ? parseOff({ code, ...res.product }) : undefined;
  } catch (e) {
    if (e instanceof SourceError && e.kind === "notfound") return undefined;
    throw e;
  }
}

/** GTIN-Vorwahlen für Deutschland, Österreich, Schweiz und Handelsmarken (z. B. Aldi, Lidl). */
const nearby = (f: Food) => /^(4[0-4]|9[01]|76|2)/.test(f.barcode ?? "");

export async function offSearch(q: string, signal?: AbortSignal): Promise<Food[]> {
  const params = new URLSearchParams({ q, langs: "de,en", page_size: "50", fields: FIELDS });
  const res = await getJson<{ hits?: Raw[] }>(`https://search.openfoodfacts.org/search?${params}`, signal);
  const foods = (res.hits ?? []).map(parseOff).filter((f): f is Food => f !== undefined && f.per100.kcal !== undefined);
  return [...foods.filter(nearby), ...foods.filter((f) => !nearby(f))].slice(0, 25);
}
