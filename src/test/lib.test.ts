import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportJson, importBackup, parseBackup, toCsv, wipe } from "@/lib/backup";
import { normalizeBarcode } from "@/lib/barcode";
import { addDays, diffDays, isISODate } from "@/lib/dates";
import { addEntries, db, foodItem, saveFood, type Food } from "@/lib/db";
import { activityKcal, calcTargets, forecast, fmtNutrient, nutrientsOf, parseNum, perPortion, streak, sum, targetFor, weightTrend, type Profile } from "@/lib/nutrition";
import { lookupBarcode, rankFoods } from "@/lib/sources";
import { offSearch, parseOff } from "@/lib/sources/off";
import { parseUsda } from "@/lib/sources/usda";

const profile: Profile = { sex: "m", birthYear: 1990, height: 180, activity: 1.4, goal: "lose", pace: 0.5 };
const own: Food = { id: "own:1", source: "own", name: "Brot", barcode: "4006381333931", basis: "g", per100: { kcal: 250, protein: 8 }, servings: [], updatedAt: 1 };

describe("Ziele", () => {
  it("rechnet Mifflin-St Jeor mit Defizit", () => {
    const r = calcTargets(profile, 80, 2020); // BMR 1780
    expect(r.need).toBe(2492);
    expect(r.targets.kcal).toBe(1940);
    const { protein, carbs, fat } = r.targets;
    expect(Math.abs(protein * 4 + carbs * 4 + fat * 9 - 1940)).toBeLessThan(10);
  });
  it("unterschreitet die Untergrenze nicht und meldet das", () => {
    const r = calcTargets({ ...profile, sex: "f", height: 155, activity: 1.2, pace: 0.75 }, 50, 2026);
    expect(r.targets.kcal).toBe(1200);
    expect(r.raised).toBe(true);
  });
  it("rechnet Minderjährigen kein Defizit aus", () => {
    const r = calcTargets({ ...profile, birthYear: 2010 }, 60, 2026);
    expect(r.adult).toBe(false);
    expect(Math.abs(r.targets.kcal - r.need)).toBeLessThanOrEqual(5);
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
  const points = [0, 7, 14].map((d) => ({ date: addDays("2026-01-01", d), weight: 80 - d / 14 }));
  it("schätzt das Zieldatum", () => {
    const f = forecast(points, 78, "2026-01-15");
    expect(f?.perWeek).toBeCloseTo(-0.5);
    expect(diffDays(f!.date!, "2026-01-15")).toBeGreaterThanOrEqual(14);
    expect(diffDays(f!.date!, "2026-01-15")).toBeLessThanOrEqual(15);
  });
  it("schweigt bei falscher Richtung oder zu wenig Daten", () => {
    expect(forecast(points, 85, "2026-01-15")?.date).toBeUndefined();
    expect(forecast(points.slice(0, 2), 78, "2026-01-15")).toBeUndefined();
  });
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
  it("Open Food Facts: Einheiten, kJ-Ersatz, Bewertung", () => {
    const f = parseOff({
      code: "123", product_name: "Drink", nutriments: { energy_100g: 418.4, "vitamin-c_100g": 0.03, sodium_100g: 0.4, fat_100g: "" },
      product_quantity: "500", product_quantity_unit: "ml", nutriscore_grade: "not-applicable", nova_group: 4,
      allergens_tags: ["en:milk"], additives_tags: ["en:e330", "en:e322i"],
    })!;
    expect(f.per100.kcal).toBeCloseTo(100);
    expect(f.per100.vitC).toBeCloseTo(30);
    expect(f.per100.salt).toBeCloseTo(1);
    expect(f.per100.fat).toBeUndefined();
    expect(f).toMatchObject({ basis: "ml", nova: 4, allergens: ["Milch"], additives: ["E 330", "E 322i"] });
    expect(f.nutriScore).toBeUndefined();
  });
  it("Open Food Facts: keine Allergenangabe ist nicht 'keine Allergene'", () => {
    expect(parseOff({ code: "1", product_name: "x", allergens_tags: [] })?.allergens).toBeUndefined();
    expect(parseOff({ code: "1" })).toBeUndefined();
  });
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
  it("sortiert Treffer", () => {
    const list = [{ name: "Milchreis mit Äpfeln" }, { name: "Vollmilch" }, { name: "Milch" }];
    expect(rankFoods(list, "milch").map((f) => f.name)).toEqual(["Milch", "Milchreis mit Äpfeln", "Vollmilch"]);
    expect(rankFoods(list, "apfeln")).toHaveLength(1);
    expect(rankFoods([{ name: "Haferflockenplätzchen" }, { name: "Hafer Flocken" }], "haferflocken")[0].name).toBe("Hafer Flocken");
  });
  it("Open Food Facts: zerlegt verklebte Tags mit Steuerzeichen", () => {
    const f = parseOff({ code: "1", product_name: "x", traces_tags: ["en:\u001fen:milk\u001f \u001fen:nuts\u001f", "en:milk"] });
    expect(f?.traces).toEqual(["Milch", "Schalenfrüchte"]);
  });
});

describe("Speicher", () => {
  beforeEach(async () => {
    await wipe();
    await db.settings.put({ id: "me", profile, manualTargets: false, addActivity: true, createdAt: 1, usdaKey: "geheim" });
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
