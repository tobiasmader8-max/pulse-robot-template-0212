import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import bls from "../../public/bls.json";
import { exportJson, parseBackup } from "@/lib/backup";
import { addDays } from "@/lib/dates";
import { db, foodItem, setDay, type Entry } from "@/lib/db";
import { ensureDefaults } from "@/lib/goal";
import { findHabits, isAlcohol } from "@/lib/habits";
import type { Nutrients } from "@/lib/nutrition";
import { parseOff } from "@/lib/sources/off";

const D = "2026-12-28";
const entry = (date: string, base: Nutrients, name = "Essen"): Entry => ({ id: date + name, date, meal: "lunch", createdAt: 1, name, unit: "quick", amount: 1, baseAmount: 1, base });
/** n Tage davor mit denselben Werten */
const usual = (n: number, base: Nutrients) => Array.from({ length: n }, (_, i) => entry(addDays(D, -i - 1), base));

describe("Alkohol erkennen", () => {
  it.each(["Pils", "Weißbier", "Augustiner Helles", "Glas Rotwein", "Aperol Spritz", "Gin-Tonic", "Eierlikör", "Radler", "Weißweinschorle", "Jägermeister", "Guinness Stout"])("%s", (name) => expect(isAlcohol({ name })).toBe(true));
  it.each(["Schwein", "Bierschinken", "Rotweinsauce", "Rotwein-Soße", "Weinessig", "Weintrauben", "Rumpsteak", "Ginger Ale", "Malzbier", "Pizza Margarita", "Helles Brötchen", "Weißbier alkoholfrei", "Pils 0,0 %", "Traubensaft", "Hühnerbrust", "Weingummi"])("nicht: %s", (name) => expect(isAlcohol({ name })).toBe(false));
  it("nutzt Volumenprozent und den Bundeslebensmittelschlüssel, wo es sie gibt", () => {
    expect(isAlcohol({ name: "Hugo Boss Limo", alcohol: 0 })).toBe(false);
    expect(isAlcohol({ name: "Hausmarke", alcohol: 5 })).toBe(true);
    expect(isAlcohol({ name: "Kefir", alcohol: 0.5 })).toBe(false);
    const food = parseOff({ code: "1", product_name: "Hausmarke", nutriments: { "energy-kcal_100g": 42, "alcohol_100g": 4.9 } })!;
    expect(isAlcohol(foodItem(food, 500))).toBe(true);
    const names = (bls as unknown as { foods: [string, string][] }).foods.filter(([code, name]) => isAlcohol({ name, foodId: `bls:${code}` })).map(([, name]) => name);
    expect(names).toContain("Cocktail, Mojito");
    expect(names.filter((n) => /alkoholfrei|0,0/.test(n))).toEqual([]);
  });
});

describe("Auffällige Tage", () => {
  it("vergleicht mit den eigenen üblichen Mengen", () => {
    const find = (sugar: number, n = 7) => findHabits([...usual(n, { sugar: 50 }), entry(D, { sugar })], new Set(), D).get(D);
    expect(find(74)).toBeUndefined();
    expect(find(75)).toEqual([{ habit: "sugar", value: 75, usual: 50 }]);
    expect(find(200, 6)).toBeUndefined();
  });
  it("meldet kleine Mengen nicht, auch wenn sie das Übliche übersteigen", () => {
    expect(findHabits([...usual(10, { sugar: 5, salt: 1 }), entry(D, { sugar: 20, salt: 2.5 })], new Set(), D).size).toBe(0);
  });
  it("sammelt mehrere Auffälligkeiten und braucht für Alkohol keinen Vergleich", () => {
    const list = [...usual(10, { sugar: 40, salt: 5, satFat: 20 }), entry(D, { sugar: 100, salt: 9, satFat: 40 }), entry(D, {}, "Pils")];
    expect(findHabits(list, new Set(), D).get(D)!.map((h) => h.habit)).toEqual(["sugar", "alcohol", "salt", "satFat"]);
    expect(findHabits([entry(D, {}, "Pils")], new Set(), D).get(D)).toEqual([{ habit: "alcohol", names: ["Pils"] }]);
  });
  it("zählt unvollständige Tage nicht zum Üblichen, wohl aber selbst als auffällig", () => {
    const low = usual(20, { sugar: 5 }), skip = new Set(low.slice(0, 14).map((e) => e.date));
    expect(findHabits([...low, entry(D, { sugar: 90 })], skip, D).size).toBe(0);
    expect(findHabits([...low, entry(D, { sugar: 90 })], new Set([D]), D).size).toBe(1);
  });
});

describe("Unvollständige Tage speichern", () => {
  it("behält Tagesart und Markierung unabhängig voneinander, auch im Backup", async () => {
    await ensureDefaults();
    await setDay(D, { incomplete: true });
    expect(await db.days.get(D)).toEqual({ date: D, incomplete: true });
    await setDay(D, { type: "climb" });
    expect(parseBackup(await exportJson())!.days).toEqual([{ date: D, type: "climb", incomplete: true }]);
    await setDay(D, { incomplete: undefined });
    expect(parseBackup(await exportJson())!.days).toEqual([{ date: D, type: "climb" }]);
  });
});
