import "fake-indexeddb/auto";
import Dexie from "dexie";
import { expect, it } from "vitest";

const settings = { id: "me", profile: { sex: "m", birthYear: 1990, height: 180, activity: 1.4, goal: "lose", pace: 0.5, goalWeight: 78 }, manualTargets: false, addActivity: true, createdAt: 1, usdaKey: "k" };
const targets = [{ from: "2026-12-01", kcal: 1900, protein: 130, carbs: 190, fat: 63 }, { from: "2026-12-28", kcal: 1700, protein: 128, carbs: 170, fat: 57 }];
const entry = { id: "e", date: "2026-12-28", meal: "lunch", createdAt: 1, name: "Skyr", unit: "g", foodId: "off:1", amount: 150, baseAmount: 100, base: { kcal: 63 } };
const food = { id: "off:1", source: "off", name: "Skyr", barcode: "1", basis: "g", per100: { kcal: 63 }, servings: [], updatedAt: 1, favorite: 1, nutriScore: "a", nova: 1, allergens: ["Milch"] };
const clean = { id: "off:1", source: "off", name: "Skyr", barcode: "1", basis: "g", per100: { kcal: 63 }, servings: [], updatedAt: 1, favorite: 1 };
const pct = { protein: 30, carbs: 40, fat: 30 };

it("übernimmt eine Datenbank der ersten Version ohne Verlust", async () => {
  const old = new Dexie("tagwaage");
  old.version(1).stores({ foods: "id, barcode, lastUsed, favorite, source", entries: "id, date", recipes: "id, updatedAt", activities: "id, date", measurements: "date", targets: "from", settings: "id" });
  await old.table("settings").put(settings);
  await old.table("targets").bulkPut(targets);
  await old.table("entries").put(entry);
  await old.table("foods").put(food);
  await old.table("measurements").put({ date: "2026-12-28", weight: 82.5 });
  old.close();

  const { db } = await import("@/lib/db");
  const { ensureDefaults } = await import("@/lib/goal");
  await ensureDefaults();
  const s = await db.settings.get("me");
  expect(s).toMatchObject({ usdaKey: "k", addActivity: true, goal: { kcal: 1700, mode: "percent", pct } });
  expect(s).not.toHaveProperty("profile");
  expect(await db.targets.toArray()).toEqual(targets);
  expect(await db.entries.toArray()).toEqual([entry]);
  expect(await db.foods.toArray()).toEqual([clean]);
  expect(await db.measurements.count()).toBe(1);
});

it("liest ein Backup der ersten Version", async () => {
  const { parseBackup } = await import("@/lib/backup");
  const data = parseBackup(JSON.stringify({ app: "tagwaage", version: 1, data: { foods: [food], entries: [entry], recipes: [], activities: [], measurements: [], targets, settings: [settings] } }));
  expect(data?.settings[0].goal).toMatchObject({ kcal: 1700, pct });
  expect(data?.entries).toEqual([entry]);
  expect(data?.foods).toEqual([clean]);
});
