import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportJson, parseBackup, wipe } from "@/lib/backup";
import { correctFood, db, deleteFood, type Food } from "@/lib/db";
import { dayGoal } from "@/lib/goal";
import { PRESETS, targetRow } from "@/lib/nutrition";

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
vi.stubGlobal("localStorage", store());
vi.stubGlobal("sessionStorage", store());
const { clearBatch, defaultMeal, getBatch, logItems, rememberMeal } = await import("@/features/add/log");

const item = { name: "Bergkäse", unit: "g" as const, amount: 40, baseAmount: 100, base: { kcal: 404 } };
const food: Food = { id: "bls:1", source: "bls", name: "Käse", basis: "g", per100: { kcal: 400 }, servings: [], updatedAt: 1, favorite: 1, lastAmount: 40 };

describe("Eintragen", () => {
  beforeEach(async () => { await wipe(); clearBatch(); toast.mockClear(); toast.error.mockClear(); });

  it("nennt Mahlzeit und Tag, zählt mit und lässt sich zurücknehmen", async () => {
    expect(await logItems([item], { date: "2026-12-27", meal: "dinner", today: "2026-12-29" })).toBe(true);
    await logItems([item, item], { date: "2026-12-29", meal: "snack", today: "2026-12-29" });
    expect(toast.mock.calls.map((c) => c[0])).toEqual(["Bergkäse eingetragen: Abendessen, Sonntag", "2 Lebensmittel eingetragen: Snacks"]);
    expect(getBatch()).toHaveLength(3);
    toast.mock.calls[1][1].action.onClick();
    await vi.waitFor(async () => expect(await db.entries.count()).toBe(1));
    await vi.waitFor(() => expect(getBatch()).toHaveLength(1));
  });
  it("meldet, wenn nichts gespeichert wurde", async () => {
    const add = vi.spyOn(db.entries, "bulkAdd").mockRejectedValueOnce(new Error("voll"));
    expect(await logItems([item], { date: "2026-12-29", meal: "snack", today: "2026-12-29" })).toBe(false);
    expect(toast.error).toHaveBeenCalledOnce();
    expect(getBatch()).toHaveLength(0);
    add.mockRestore();
  });
  it("merkt sich die gewählte Mahlzeit eine halbe Stunde", () => {
    rememberMeal("dinner");
    expect(defaultMeal(Date.now() + 29 * 60_000)).toBe("dinner");
    vi.useFakeTimers({ now: new Date(2026, 11, 29, 8) });
    rememberMeal("dinner");
    vi.setSystemTime(new Date(2026, 11, 29, 9));
    expect(defaultMeal()).toBe("breakfast");
    vi.useRealTimers();
  });
});

describe("Korrektur", () => {
  beforeEach(wipe);
  it("blendet das Original aus und beim Löschen wieder ein", async () => {
    await db.foods.put(food);
    const mine: Food = { ...food, id: "own:1", source: "own" };
    await correctFood(mine, food.id);
    expect((await db.foods.get(food.id))?.replacedBy).toBe("own:1");
    const back = await deleteFood(mine);
    expect((await db.foods.get(food.id))?.replacedBy).toBeUndefined();
    await back();
    expect(await db.foods.get("own:1")).toMatchObject({ favorite: 1, lastAmount: 40 });
    expect((await db.foods.get(food.id))?.replacedBy).toBe("own:1");
  });
  it("Verweis und unvollständige Rezepte überstehen das Backup", async () => {
    await db.settings.put({ id: "me", goals: PRESETS, addActivity: false, createdAt: 1 });
    await db.targets.put(targetRow("2026-01-01", PRESETS)!);
    await db.foods.put({ ...food, replacedBy: "own:1" });
    await db.entries.put({ ...item, partial: true, id: "e", date: "2026-12-29", meal: "snack", createdAt: 1 });
    const data = parseBackup(await exportJson())!;
    expect(data.foods[0].replacedBy).toBe("own:1");
    expect(data.entries[0].partial).toBe(true);
  });
});

it("unterscheidet gewählten und vorgegebenen Pausetag", () => {
  const rows = [targetRow("2026-01-01", PRESETS)!], s = { id: "me" as const, goals: PRESETS, addActivity: false, createdAt: 1 };
  expect(dayGoal(rows, "2026-12-29", undefined, [], s)).toMatchObject({ type: "rest", picked: false });
  expect(dayGoal(rows, "2026-12-29", "rest", [], s)).toMatchObject({ type: "rest", picked: true });
  expect(dayGoal(rows, "2026-12-29", "fit", [], s)).toMatchObject({ type: "rest", picked: false });
});
