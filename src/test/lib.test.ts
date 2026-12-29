import { readFileSync } from "node:fs";
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportJson, importBackup, parseBackup, toCsv, wipe } from "@/lib/backup";
import { normalizeBarcode } from "@/lib/barcode";
import { addDays, diffDays, isISODate, todayISO } from "@/lib/dates";
import { addEntries, db, foodItem, saveFood, type Food } from "@/lib/db";
import { refreshTargets, saveGoal } from "@/lib/goal";
import { activityKcal, DEFAULT_GOAL, fmtNutrient, goalFromTargets, sameGoals, nutrientsOf, parseNum, perPortion, PRESETS, streak, sum, targetFor, targetRow, targetsFrom, weightTrend, type GoalConfig } from "@/lib/nutrition";
import { lookupBarcode, rankFoods } from "@/lib/sources";
import { offSearch, parseOff } from "@/lib/sources/off";
import { parseUsda } from "@/lib/sources/usda";

const own: Food = { id: "own:1", source: "own", name: "Brot", barcode: "4006381333931", basis: "g", per100: { kcal: 250, protein: 8 }, servings: [], updatedAt: 1 };

describe("Ziele", () => {
  const goal: GoalConfig = { kcal: 2500, mode: "kg", grams: { protein: 120, fat: 85 }, proteinPerKg: 2, carbShare: 60, pct: { protein: 30, carbs: 40, fat: 30 } };
  it("rechnet Eiweiß pro kg und teilt den Rest auf", () => {
    // 160 g = 640 kcal, bleiben 1860: 1116 kcal Kohlenhydrate, 744 kcal Fett
    expect(targetsFrom(goal, 80)).toEqual({ kcal: 2500, protein: 160, carbs: 279, fat: 83 });
  });
  it("rechnet alle drei nach Prozent, auch ohne Gewicht", () => {
    expect(targetsFrom({ ...goal, mode: "percent" })).toEqual({ kcal: 2500, protein: 188, carbs: 250, fat: 83 });
  });
  it("liefert nichts ohne Gewicht oder bei zu viel Eiweiß", () => {
    expect(targetsFrom(goal)).toBeUndefined();
    expect(targetsFrom({ ...goal, kcal: 600 }, 80)).toBeUndefined();
    expect(targetsFrom({ ...goal, kcal: 640 }, 80)).toEqual({ kcal: 640, protein: 160, carbs: 0, fat: 0 });
  });
  it("hält Eiweiß und Fett in Gramm fest und füllt mit Kohlenhydraten auf", () => {
    expect(Object.values(PRESETS).map((g) => targetsFrom(g))).toEqual([[2445, 300], [2565, 330], [2705, 365], [2985, 435]].map(([kcal, carbs]) => ({ kcal, carbs, protein: 120, fat: 85 })));
    expect(targetsFrom({ ...PRESETS.rest, kcal: 2645 })?.carbs).toBe(350);
    expect(targetsFrom({ ...PRESETS.rest, kcal: 1200 })).toBeUndefined();
  });
  it("wählt das Ziel nach Tagesart, alte Tage haben nur eines", () => {
    const rows = [{ from: "2026-01-01", kcal: 1700, protein: 1, carbs: 1, fat: 1 }, targetRow("2026-02-01", PRESETS)!];
    expect(targetFor(rows, "2026-01-15", "double")).toMatchObject({ kcal: 1700, typed: false });
    expect(targetFor(rows, "2026-02-01", "double")).toMatchObject({ kcal: 2985, typed: true });
    expect(targetFor(rows, "2026-02-01")?.kcal).toBe(2445);
  });
  it("übernimmt alte Ziele mit genau 100 Prozent", () => {
    for (const t of [{ kcal: 1700, protein: 128, carbs: 170, fat: 57 }, { kcal: 1999, protein: 77, carbs: 211, fat: 93 }]) {
      const { kcal, pct } = goalFromTargets(t);
      expect(kcal).toBe(t.kcal);
      expect(pct.protein + pct.carbs + pct.fat).toBe(100);
    }
    expect(goalFromTargets({ kcal: 1800, protein: 0, carbs: 0, fat: 0 })).toEqual({ ...DEFAULT_GOAL, kcal: 1800 });
  });
  it("nimmt das Ziel, das am jeweiligen Tag galt", () => {
    const t = { protein: 1, carbs: 1, fat: 1 };
    const rows = [{ from: "2026-01-10", kcal: 2000, ...t }, { from: "2026-02-01", kcal: 1800, ...t }];
    expect(targetFor(rows, "2026-01-31")?.kcal).toBe(2000);
    expect(targetFor(rows, "2026-02-01")?.kcal).toBe(1800);
    expect(targetFor(rows, "2025-12-01")?.kcal).toBe(2000);
  });
});

describe("Nährwerte", () => {
  it("behandelt fehlende Werte nicht als 0", () => {
    const s = sum([{ kcal: 100, iron: 2 }, { kcal: 50 }]);
    expect(s.total).toEqual({ kcal: 150, iron: 2 });
    expect(s.known.iron).toBe(1);
    expect(s.total.vitC).toBeUndefined();
    expect(fmtNutrient("vitC", undefined)).toBe("keine Angabe");
  });
  it("skaliert Mengen und Portionen", () => {
    expect(nutrientsOf(foodItem(own, 50)).kcal).toBe(125);
    expect(perPortion([foodItem(own, 200), foodItem(own, 200)], 4).kcal).toBe(250);
  });
  it("liest Dezimalkomma", () => {
    expect(parseNum("1,5")).toBe(1.5);
    expect(parseNum("80.")).toBe(80);
    expect(parseNum("1.200")).toBe(1200);
    expect(parseNum("1.200,5")).toBe(1200.5);
    expect(parseNum("0.125")).toBe(0.125);
    expect(parseNum("")).toBeUndefined();
    expect(parseNum("abc")).toBeUndefined();
    expect(parseNum("-3")).toBeUndefined();
  });
  it("zieht den Ruheumsatz beim Sport ab", () => expect(activityKcal(8, 80, 30)).toBe(280));
});

describe("Tage", () => {
  it("übersteht die Zeitumstellung", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(diffDays("2026-10-26", "2026-10-24")).toBe(2);
    const days = new Set(Array.from({ length: 10 }, (_, i) => addDays("2026-03-24", i)));
    expect(streak(days, "2026-04-02")).toBe(10);
    expect(streak(days, "2026-04-03")).toBe(10);
    expect(streak(days, "2026-04-04")).toBe(0);
  });
  it("prüft Datumsangaben", () => {
    expect(isISODate("2026-02-30")).toBe(false);
    expect(isISODate("2028-02-29")).toBe(true);
  });
});

describe("Gewicht", () => {
  it("glättet Ausreißer", () => {
    const t = weightTrend([{ date: "2026-01-01", weight: 80 }, { date: "2026-01-02", weight: 82 }]);
    expect(t[1].trend).toBeCloseTo(80.24);
  });
});

describe("Barcode", () => {
  it.each([
    ["4006381333931", undefined, "4006381333931"],
    ["4006381333932", undefined, undefined],
    ["036000291452", undefined, "0036000291452"],
    ["96385074", undefined, "96385074"],
    ["04252614", "upc_e", "0042100005264"],
    ["123", undefined, undefined],
    ["40063813339a1", undefined, undefined],
  ])("%s (%s) → %s", (raw, format, out) => expect(normalizeBarcode(raw, format)).toBe(out));
});

describe("Datenquellen lesen", () => {
  it("Open Food Facts: Einheiten, kJ-Ersatz, Packung", () => {
    const f = parseOff({
      code: "123", product_name: "Drink", nutriments: { energy_100g: 418.4, "vitamin-c_100g": 0.03, sodium_100g: 0.4, fat_100g: "" },
      product_quantity: "500", product_quantity_unit: "ml",
    })!;
    expect(f.per100.kcal).toBeCloseTo(100);
    expect(f.per100.vitC).toBeCloseTo(30);
    expect(f.per100.salt).toBeCloseTo(1);
    expect(f.per100.fat).toBeUndefined();
    expect(f).toMatchObject({ basis: "ml", servings: [{ label: "Packung", amount: 500 }] });
  });
  it("Open Food Facts: ohne Namen kein Treffer", () => expect(parseOff({ code: "1" })).toBeUndefined());
  it("Open Food Facts: Suche säubert Marken und zeigt hiesige Produkte zuerst", async () => {
    const hit = (code: string, brands: string[]) => ({ code, brands, product_name: code, nutriments: { "energy-kcal_100g": 1 } });
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ hits: [hit("5400119538442", ["xx:delhaize"]), hit("4316268627979", ["xx:k-classic"]), { code: "4", product_name: "ohne kcal" }] })));
    expect((await offSearch("skyr")).map((f) => f.brand)).toEqual(["k-classic", "delhaize"]);
    vi.unstubAllGlobals();
  });
  it("USDA: Kohlenhydrate nach EU-Zählung, Salz aus Natrium", () => {
    const f = parseUsda({ fdcId: 1, description: "OATS", foodNutrients: [
      { nutrientId: 1005, value: 60 }, { nutrientId: 1079, value: 10 }, { nutrientId: 1093, value: 400 }] })!;
    expect(f.name).toBe("Oats");
    expect(f.per100).toEqual({ carbs: 50, fiber: 10, salt: 1 });
  });
  it("findet Grundnahrungsmittel unter ihrem Alltagsnamen", () => {
    const names = (JSON.parse(readFileSync("public/bls.json", "utf8")) as { foods: [string, string][] }).foods.map((f) => ({ name: f[1] }));
    const first = (q: string) => rankFoods(names, q, 3).map((f) => f.name).join(" | ");
    for (const [q, want] of [["milch", /Vollmilch/], ["quark", /^Speisequark/], ["ei", /^Hühnerei roh/], ["butter", /^Süßrahmbutter/], ["brot", /Vollkornbrot/], ["reis", /^Reis gekocht/], ["haferflocken", /^Hafer Flocken/], ["nudeln", /^Eierteigwaren/], ["öl", /^Olivenöl/], ["karotten", /^Karotte/], ["apfel", /^Apfel roh/], ["hähnchen", /^Hähnchen Brustfilet/]] as const) expect(first(q), q).toMatch(want);
  });
  it("sortiert Treffer", () => {
    const list = [{ name: "Milchreis mit Äpfeln" }, { name: "Vollmilch" }, { name: "Milch" }];
    expect(rankFoods(list, "milch").map((f) => f.name)).toEqual(["Milch", "Vollmilch", "Milchreis mit Äpfeln"]);
    expect(rankFoods(list, "apfeln")).toHaveLength(1);
    expect(rankFoods([{ name: "Haferflockenplätzchen" }, { name: "Hafer Flocken" }], "haferflocken")[0].name).toBe("Hafer Flocken");
  });
});

describe("Speicher", () => {
  beforeEach(async () => {
    await wipe();
    await db.settings.put({ id: "me", goals: sameGoals(DEFAULT_GOAL), addActivity: true, createdAt: 1, usdaKey: "geheim" });
    await db.targets.put({ from: "2026-01-01", kcal: 2000, protein: 1, carbs: 1, fat: 1 });
  });
  afterEach(() => vi.unstubAllGlobals());
  const respond = (fn: (url: string) => Response) => {
    const mock = vi.fn(async (url: string) => fn(url));
    vi.stubGlobal("fetch", mock);
    return mock;
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("bevorzugt eigene Produkte ohne Netzabfrage", async () => {
    await saveFood(own);
    const f = respond(() => json({}));
    expect(await lookupBarcode("4006381333931")).toMatchObject({ status: "found", food: { id: "own:1" } });
    expect(f).not.toHaveBeenCalled();
  });
  it("fragt nach Open Food Facts die USDA und merkt sich das Ergebnis", async () => {
    const f = respond((url) => url.includes("openfoodfacts") ? json({}, 404)
      : json({ foods: [{ fdcId: 9, description: "Soup", gtinUpc: "036000291452", foodNutrients: [{ nutrientId: 1008, value: 40 }] }] }));
    expect(await lookupBarcode("0036000291452")).toMatchObject({ status: "found", food: { id: "usda:9" } });
    await lookupBarcode("0036000291452");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("unterscheidet nicht gefunden von nicht erreichbar", async () => {
    respond((url) => (url.includes("openfoodfacts") ? json({ status: 0 }) : json({ foods: [] })));
    expect(await lookupBarcode("96385074")).toEqual({ status: "missing", failed: [] });
    respond((url) => (url.includes("openfoodfacts") ? json({}, 503) : json({ foods: [] })));
    expect(await lookupBarcode("96385074")).toMatchObject({ failed: [{ source: "off", error: { kind: "limit" } }] });
  });
  it("behält alte Einträge, wenn sich das Lebensmittel ändert", async () => {
    await saveFood({ ...own, favorite: 1 });
    await addEntries([foodItem(own, 100)], "2026-01-02", "lunch");
    await saveFood({ ...own, per100: { kcal: 999 } });
    expect(nutrientsOf((await db.entries.toArray())[0]).kcal).toBe(250);
    expect(await db.foods.get("own:1")).toMatchObject({ favorite: 1, lastAmount: 100, per100: { kcal: 999 } });
  });
  it("sichert und stellt wieder her, ohne den USDA-Schlüssel", async () => {
    await saveFood(own);
    await addEntries([foodItem(own, 80)], "2026-01-02", "snack");
    const before = await db.entries.toArray();
    const text = await exportJson();
    expect(text).not.toContain("geheim");
    await wipe();
    await importBackup(parseBackup(text)!);
    expect(await db.entries.toArray()).toEqual(before);
    expect(await db.foods.count()).toBe(1);
  });
  it("passt das Eiweiß an ein neues Gewicht an, aber nur im kg-Modus", async () => {
    await saveGoal("rest", { ...DEFAULT_GOAL, mode: "kg" }, 80);
    expect((await db.targets.orderBy("from").last())?.protein).toBe(160);
    await db.measurements.put({ date: todayISO(), weight: 85 });
    await refreshTargets();
    expect((await db.targets.orderBy("from").last())?.protein).toBe(170);
    expect((await db.targets.get("2026-01-01"))?.kcal).toBe(2000);
    await saveGoal("rest", DEFAULT_GOAL);
    await db.measurements.put({ date: todayISO(), weight: 90 });
    await refreshTargets();
    expect((await db.targets.orderBy("from").last())?.protein).toBe(150);
  });
  it("ändert nur die gespeicherte Tagesart", async () => {
    await saveGoal("double", { ...PRESETS.double, kcal: 3200 });
    const row = (await db.targets.orderBy("from").last())!;
    expect(row.types?.double.kcal).toBe(3200);
    expect(row.types?.rest.kcal).toBe(2000);
    await db.days.put({ date: todayISO(), type: "double" });
    const back = parseBackup(await exportJson())!;
    expect(back.days).toEqual([{ date: todayISO(), type: "double" }]);
    expect(back.settings[0].goals.double.kcal).toBe(3200);
  });
  it("lehnt kaputte Backups ab", () => {
    expect(parseBackup("{")).toBeUndefined();
    expect(parseBackup('{"app":"andere","version":1}')).toBeUndefined();
  });
  it("schreibt CSV für deutsches Excel und entschärft Formeln", async () => {
    await addEntries([{ ...foodItem(own, 50), name: "=1+1;x" }], "2026-01-02", "lunch");
    const csv = toCsv(await db.entries.toArray());
    expect(csv).toContain(`2026-01-02;Mittagessen;"'=1+1;x";;50;g;125`);
  });
});
