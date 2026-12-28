import { db, saveFood, type Food, type SourceId } from "../db";
import { SourceError } from "./http";
import { offByBarcode } from "./off";
import { usdaByBarcode } from "./usda";

const MAX_AGE = 30 * 86_400_000;

export type Lookup =
  | { status: "found"; food: Food }
  /** failed: Quellen, die nicht geantwortet haben. Dann ist "nicht gefunden" keine sichere Aussage. */
  | { status: "missing"; failed: { source: SourceId; error: unknown }[] };

/** Reihenfolge: eigene Produkte, frischer Zwischenspeicher, Open Food Facts, USDA, alter Zwischenspeicher. */
export async function lookupBarcode(code: string, usdaKey?: string): Promise<Lookup> {
  const local = await db.foods.where("barcode").equals(code).toArray();
  const own = local.find((f) => f.source === "own");
  if (own) return { status: "found", food: own };
  const cached = local.sort((a, b) => b.updatedAt - a.updatedAt)[0];
  if (cached && Date.now() - cached.updatedAt < MAX_AGE) return { status: "found", food: cached };

  const failed: { source: SourceId; error: unknown }[] = [];
  let partial: Food | undefined;
  const sources: [SourceId, () => Promise<Food | undefined>][] = [
    ["off", () => offByBarcode(code)],
    ["usda", () => usdaByBarcode(code, usdaKey)],
  ];
  for (const [source, get] of sources) {
    try {
      const food = await get();
      if (food?.per100.kcal !== undefined) return { status: "found", food: await saveFood(food) };
      partial ??= food;
    } catch (error) {
      failed.push({ source, error: error instanceof SourceError ? error : new SourceError("server") });
    }
  }
  if (cached) return { status: "found", food: cached };
  if (partial) return { status: "found", food: await saveFood(partial) };
  return { status: "missing", failed };
}

export const normalizeText = (s: string) =>
  s.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Alle Wörter müssen vorkommen, auch zusammengeschrieben ("Haferflocken" findet "Hafer Flocken"). Treffer am Anfang und kurze Namen zuerst. */
export function rankFoods<T extends { name: string; brand?: string }>(foods: T[], q: string, limit = 20): T[] {
  const words = normalizeText(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: [number, T][] = [];
  for (const f of foods) {
    const hay = normalizeText(`${f.name} ${f.brand ?? ""}`);
    const joined = hay.replace(/[^a-z0-9]/g, "");
    if (!words.every((w) => hay.includes(w) || (w.length >= 6 && joined.includes(w)))) continue;
    const start = hay.startsWith(words[0]) || joined.startsWith(words[0]) ? 0 : hay.includes(` ${words[0]}`) ? 50 : 100;
    scored.push([start + f.name.length, f]);
  }
  return scored.sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, f]) => f);
}

export async function refreshOff(code: string) {
  const food = await offByBarcode(code);
  if (food?.per100.kcal !== undefined) await saveFood(food);
}
