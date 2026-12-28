import { sameGtin } from "../barcode";
import type { Food } from "../db";
import type { NutrientKey, Nutrients } from "../nutrition";
import { getJson, num } from "./http";

const URL_SEARCH = "https://api.nal.usda.gov/fdc/v1/foods/search";
/** Nährstoff-IDs in Reihenfolge der Bevorzugung; Einheiten entsprechen bereits unseren. */
const IDS: Partial<Record<NutrientKey, number[]>> = {
  kcal: [1008, 2048, 2047], protein: [1003], carbs: [1005, 1050], fat: [1004], sugar: [2000, 1063], satFat: [1258],
  fiber: [1079, 2033], vitA: [1106], vitB1: [1165], vitB2: [1166], vitB3: [1167], vitB6: [1175], vitB9: [1177],
  vitB12: [1178], vitC: [1162], vitD: [1114], vitE: [1109], vitK: [1185], calcium: [1087], iron: [1089],
  magnesium: [1090], potassium: [1092], zinc: [1095], iodine: [1100], selenium: [1103], phosphorus: [1091],
};

type Raw = {
  fdcId: number; description?: string; brandName?: string; brandOwner?: string; gtinUpc?: string; ingredients?: string;
  servingSize?: number; servingSizeUnit?: string; householdServingFullText?: string;
  foodNutrients?: { nutrientId?: number; value?: number }[];
};

export function parseUsda(p: Raw): Food | undefined {
  if (!p.fdcId || !p.description) return undefined;
  const values = new Map((p.foodNutrients ?? []).map((n) => [n.nutrientId, num(n.value)]));
  const per100: Nutrients = {};
  for (const [key, ids] of Object.entries(IDS)) {
    const v = ids.map((id) => values.get(id)).find((x) => x !== undefined);
    if (v !== undefined) per100[key as NutrientKey] = v;
  }
  // In den USA zählen Ballaststoffe zu den Kohlenhydraten, in der EU nicht.
  if (per100.carbs !== undefined && per100.fiber !== undefined) per100.carbs = Math.max(0, per100.carbs - per100.fiber);
  const sodium = values.get(1093);
  if (sodium !== undefined) per100.salt = (sodium * 2.5) / 1000;
  const unit = p.servingSizeUnit?.toLowerCase();
  const isMl = unit === "ml" || unit === "mlt";
  const size = num(p.servingSize);
  const known = isMl || unit === "g" || unit === "grm";
  return {
    id: `usda:${p.fdcId}`,
    source: "usda",
    name: p.description.replace(/\S+/g, (w) => (w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w)),
    brand: p.brandName ?? p.brandOwner,
    barcode: p.gtinUpc,
    basis: isMl ? "ml" : "g",
    per100,
    servings: size && known ? [{ label: "Portion", amount: size }] : [],
    ingredients: p.ingredients || undefined,
    updatedAt: Date.now(),
  };
}

const query = async (q: string, types: string, key: string | undefined, size: number, signal?: AbortSignal) => {
  const params = new URLSearchParams({ api_key: key || "DEMO_KEY", query: q, dataType: types, pageSize: String(size) });
  const res = await getJson<{ foods?: Raw[] }>(`${URL_SEARCH}?${params}`, signal);
  return res.foods ?? [];
};

export async function usdaByBarcode(code: string, key?: string, signal?: AbortSignal) {
  // Je nach Hersteller mit oder ohne führende Null gespeichert.
  const short = code.length === 13 && code.startsWith("0") ? code.slice(1) : code;
  const foods = await query(short, "Branded", key, 10, signal);
  const hit = foods.find((f) => f.gtinUpc && sameGtin(f.gtinUpc, code));
  return hit ? parseUsda({ ...hit, gtinUpc: code }) : undefined;
}

export const usdaSearch = async (q: string, key?: string, signal?: AbortSignal) =>
  (await query(q, "Foundation,SR Legacy,Branded", key, 24, signal))
    .map(parseUsda)
    .filter((f): f is Food => f !== undefined && f.per100.kcal !== undefined);
