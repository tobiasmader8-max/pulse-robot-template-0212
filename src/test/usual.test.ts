import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import type { Entry, Meal } from "@/lib/db";
import { usualFor } from "@/lib/usual";

const D = "2026-12-28";
const e = (foodId: string | undefined, meal: Meal, ago: number, more: Partial<Entry> = {}): Entry => ({ id: `${foodId}${meal}${ago}`, date: addDays(D, -ago), meal, createdAt: 1, name: "x", unit: "g", amount: 1, baseAmount: 1, base: {}, foodId, ...more });

describe("Vorschläge je Mahlzeit", () => {
  it("stellt nach oben, was sonst in dieser Mahlzeit steht", () => {
    const list = [e("hafer", "breakfast", 1), e("hafer", "breakfast", 2), e("hafer", "breakfast", 3), e("brot", "breakfast", 1), e("reis", "lunch", 1), e("reis", "lunch", 2)];
    expect(usualFor(list, "breakfast", D)).toEqual(["hafer", "brot"]);
    expect(usualFor(list, "lunch", D)).toEqual(["reis"]);
    expect(usualFor(list, "snack", D)).toEqual([]);
  });
  it("gewichtet Kürzliches stärker und zählt jeden Tag einmal", () => {
    expect(usualFor([e("alt", "dinner", 50), e("alt", "dinner", 51), e("neu", "dinner", 1)], "dinner", D)).toEqual(["neu", "alt"]);
    expect(usualFor([e("a", "snack", 1), e("a", "snack", 1), e("a", "snack", 1), e("b", "snack", 1), e("b", "snack", 2)], "snack", D)).toEqual(["b", "a"]);
  });
  it("nimmt Rezepte mit, aber keine Schnelleinträge, künftigen oder sehr alten Tage", () => {
    expect(usualFor([e(undefined, "lunch", 1, { recipeId: "r" }), e(undefined, "lunch", 1), e("z", "lunch", -1), e("w", "lunch", 61)], "lunch", D)).toEqual(["r"]);
  });
});
