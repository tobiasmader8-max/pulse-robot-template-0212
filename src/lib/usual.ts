import { diffDays, type ISODate } from "./dates";
import type { Entry, Meal } from "./db";

/** So weit zurück zählt, was du sonst isst. */
export const USUAL_DAYS = 60;

/** Kennungen von Lebensmitteln und Rezepten, die sonst in dieser Mahlzeit stehen: oft und kürzlich zuerst. Jeder Tag zählt einmal. */
export function usualFor(entries: Entry[], meal: Meal, today: ISODate): string[] {
  const score = new Map<string, number>(), counted = new Set<string>();
  for (const e of entries) {
    const id = e.foodId ?? e.recipeId, age = diffDays(today, e.date);
    if (!id || e.meal !== meal || age < 0 || age > USUAL_DAYS || counted.has(`${id} ${e.date}`)) continue;
    counted.add(`${id} ${e.date}`);
    score.set(id, (score.get(id) ?? 0) + 0.5 ** (age / 14));
  }
  return [...score].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
