import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { answersOf, matches, type Answers } from "@/lib/answers";
import { addressOf, pair, unpair, unseal } from "@/lib/bridge";
import { addDays, todayISO } from "@/lib/dates";
import { db, setDay, type Entry, type Meal, type Recipe } from "@/lib/db";
import { feed, feedOf } from "@/lib/feed";
import { ensureDefaults } from "@/lib/goal";
import type { Nutrients } from "@/lib/nutrition";

const D = "2026-12-28", at = (h: number, d = D) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00`).getTime();
let n = 0;
const eat = (name: string, meal: Meal, h: number, kcal = 700, more: Partial<Entry> = {}): Entry => ({ id: `e${n++}`, date: D, meal, createdAt: at(h), name, unit: "g", amount: 100, baseAmount: 100, base: { kcal }, ...more });
const goal = { kcal: 2400, budget: 2400, protein: 120, carbs: 300, fat: 85 };
const ask = (entries: Entry[], more: Partial<Parameters<typeof answersOf>[0]> = {}, recipes: Recipe[] = []) => answersOf({ date: D, entries, goal, open: false, sweet: null, ...more }, new Map(recipes.map((r) => [r.id, r])));
const of = (a: Answers, id: string) => (a.yes.includes(id) ? true : a.no.includes(id) ? false : null);
const day = [eat("Haferflocken", "breakfast", 8), eat("Reis mit Gemüse", "lunch", 13), eat("Kartoffeln", "dinner", 19)];

describe("Lebensmittel erkennen", () => {
  const item = (name: string) => ({ name, unit: "g" as const, amount: 1, base: {}, baseAmount: 1 });
  it.each([
    ["fleisch", ["Hähnchenbrust", "Rinderhack", "Salami", "Döner Kebab", "Wiener Schnitzel", "Leberkäse", "Beef Jerky", "Käse-Schinken-Toast"], ["Fleischtomate", "Hühnerei", "Tofu-Schnitzel", "Vegane Salami, pflanzlich", "Gemüsefrikadelle", "Burger Buns", "Limburger", "Frankfurter Kranz", "Wiener Melange", "Lachs"]],
    ["milch", ["Vollmilch", "Skyr", "Gouda jung", "Buttermilch", "Cappuccino", "Whey Vanille", "Magerquark", "Pizza Salami", "Butter"], ["Kokosmilch", "Hafermilch", "Erdnussbutter", "Leberkäse", "Butternut-Kürbis", "Mandel-Joghurt", "Veganer Käse", "Kakaobutter"]],
    ["koffein", ["Kaffee", "Espresso", "Cola Zero", "Red Bull", "Grüntee", "Club-Mate", "Booster Beere", "Latte Macchiato"], ["Kaffee entkoffeiniert", "Kaffeesahne", "Energieriegel", "Energy Balls", "Kamillentee", "Schokolade", "Tomate"]],
    ["gluten", ["Vollkornbrot", "Spaghetti", "Semmelknödel", "Weißbier", "Müsli"], ["Reisnudeln", "Buchweizenmehl", "Reiswaffeln", "Kartoffeln"]],
    ["fastfood", ["Big Mac", "Pommes", "Döner", "Pizza Margherita", "Cheeseburger"], ["Pizzateig", "Burger Buns", "Kartoffeln"]],
  ] as const)("%s", (id, yes, no) => {
    expect(yes.filter((x) => !matches(item(x), id))).toEqual([]);
    expect(no.filter((x) => matches(item(x), id))).toEqual([]);
  });
});

describe("Antworten für das Tagebuch", () => {
  it("sagt Nein nur an vollständigen Tagen", () => {
    const a = ask(day);
    expect(["fleisch", "milch", "alkohol", "koffein", "essen", "vegetarisch", "fruehstueck"].map((id) => of(a, id))).toEqual([false, false, false, false, false, true, true]);
    expect([a.kcal, a.goal]).toEqual([2100, 2400]);
    for (const b of [ask(day, { open: true }), ask(day.slice(0, 1))]) {
      expect([b.no, b.kcal]).toEqual([[], undefined]);
      expect(b.yes).toEqual(["fruehstueck"]);
    }
  });
  it("sagt ein Ja sofort", () => {
    const a = ask([eat("Steak", "lunch", 13), eat("Pils", "dinner", 20)], { open: true });
    expect(a.yes).toEqual(expect.arrayContaining(["fleisch", "alkohol"]));
    expect(a.no).toEqual(["vegan", "vegetarisch"]);
  });
  it("meldet den Überschuss schon am laufenden Tag, sobald das Ziel deutlich überschritten ist", () => {
    const late = (kcal: number) => ask([eat("Reis", "lunch", 13, kcal)], { open: true });
    expect([late(2700).yes.includes("ueberschuss"), late(2700).no.includes("defizit"), late(2500).yes.includes("ueberschuss")]).toEqual([true, true, false]);
    expect(late(2700).kcal).toBeUndefined();
  });
  it("lässt offen, was hinter „Nur Kalorien“ steckt", () => {
    const a = ask([...day, eat("Kantine", "snack", 15, 300, { unit: "quick" })]);
    expect(["fleisch", "vegetarisch", "alkohol"].map((id) => of(a, id))).toEqual([null, null, null]);
    expect(of(a, "snack")).toBe(true);
  });
  it("nimmt Uhrzeiten nur, wenn sie zum Tag gehören", () => {
    expect(of(ask([...day, eat("Espresso", "snack", 17, 2)]), "koffein")).toBe(true);
    expect(of(ask([...day, eat("Espresso", "breakfast", 17, 2)]), "koffein")).toBe(false);
    expect(of(ask([...day, eat("Nüsse", "snack", 22, 200)]), "essen")).toBe(true);
    // Alles am Abend auf einmal oder erst am nächsten Tag eingetragen.
    const evening = [eat("Haferflocken", "breakfast", 22), eat("Reis", "lunch", 22), eat("Cola", "snack", 22)], later = day.map((e) => ({ ...e, createdAt: at(9, addDays(D, 1)) + e.createdAt - at(8) }));
    for (const list of [evening, later]) expect(of(ask(list), "essen")).toBeNull();
    expect([of(ask(evening), "koffeinfrueh"), of(ask(evening), "koffein")]).toEqual([true, null]);
  });
  it("sieht in Rezepte hinein und wiegt Obst und Gemüse", () => {
    const pan: Recipe = { id: "r", kind: "recipe", name: "Pfanne", portions: 2, updatedAt: 0, items: [eat("Hähnchen", "lunch", 1), eat("Paprika", "lunch", 1, 30, { amount: 900 })] };
    const portion = eat("Pfanne", "lunch", 13, 800, { recipeId: "r", unit: "portion", amount: 1, baseAmount: 1 });
    expect([of(ask([day[0], portion], {}, [pan]), "fleisch"), of(ask([day[0], portion], {}, [pan]), "gemuese")]).toEqual([true, true]);
    expect(of(ask([day[0], { ...portion, amount: 0.5 }], {}, [pan]), "gemuese")).not.toBe(true);
  });
  it("vergleicht mit Ziel und üblichem Zucker", () => {
    const base = (b: Nutrients) => day.map((e, i) => (i ? e : { ...e, base: { kcal: 700, ...b } }));
    expect(of(ask(base({ protein: 130 })), "protein")).toBe(true);
    expect(of(ask(base({ protein: 80 })), "protein")).toBe(false);
    expect([true, false].map((sweet) => of(ask(day, { sweet }), "zucker"))).toEqual([true, false]);
    expect(of(ask(base({ sugar: 95 })), "zucker")).toBe(true);
  });
});

describe("Zu Pulswerk schicken", () => {
  const CODE = "abcdefghijklmnopqrstuv-_", box = new Map<string, Uint8Array>();
  let puts = 0;
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    await ensureDefaults();
    box.clear(); puts = 0;
    const { seal } = await import("@/lib/bridge");
    box.set(await addressOf(CODE), await seal(CODE, JSON.stringify({ v: 1, trainings: [] })));
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const id = url.split("/").pop()!;
      if (init?.method === "PUT") { puts++; box.set(id, init.body as Uint8Array); return new Response(null, { status: 204 }); }
      if (init?.method === "DELETE") { box.delete(id); return new Response(null, { status: 204 }); }
      return box.has(id) ? new Response(box.get(id) as BodyInit) : new Response(null, { status: 404 });
    });
  });
  it("verschlüsselt, ohne Namen, nur bei Änderungen und an eine eigene Adresse", async () => {
    const yesterday = addDays(todayISO(), -1);
    await db.entries.bulkAdd(day.map((e, i) => ({ ...e, date: yesterday, name: i ? e.name : "Geheime Salami" })));
    await feed();
    expect(puts).toBe(0);
    await pair(CODE);
    await feed(); await feed();
    expect(puts).toBe(1);
    const id = await addressOf(CODE, "essen"), raw = box.get(id)!, text = await unseal(CODE, raw.slice().buffer);
    expect(id).not.toBe(await addressOf(CODE));
    expect(text).not.toMatch(/Salami|Reis/);
    const got = JSON.parse(text).days[yesterday] as Answers;
    expect([got.yes.includes("fleisch"), got.kcal, got.goal]).toEqual([true, 2100, 2445]);
    await setDay(yesterday, { incomplete: true });
    await feed();
    expect([puts, (await feedOf()).days[yesterday].kcal]).toEqual([2, undefined]);
    await unpair();
    expect([box.has(id), (await db.settings.get("me"))?.bridge]).toEqual([false, undefined]);
  });
  it("schickt nichts, solange nichts eingetragen ist", async () => {
    await pair(CODE);
    await feed();
    expect(puts).toBe(0);
  });
  it("bleibt klein genug für den Zwischenspeicher", async () => {
    await db.entries.bulkAdd(Array.from({ length: 90 }, (_, i) => day.map((e) => ({ ...e, id: `${e.id}-${i}`, date: addDays(todayISO(), -i) }))).flat());
    expect(JSON.stringify(await feedOf()).length).toBeLessThan(40_000);
  });
});
