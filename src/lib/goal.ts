import { todayISO, type ISODate } from "./dates";
import { countsSport, db, latestWeight, type Activity, type Day, type Settings } from "./db";
import { DAY_TYPES, KCAL_PER_G, PRESETS, targetFor, targetRow, targetsFrom, type DayType, type GoalConfig, type Goals, type TargetRow } from "./nutrition";

/** Legt beim ersten Start die Startwerte an. Vorhandene Daten bleiben unberührt. */
export async function ensureDefaults() {
  void navigator.storage?.persist?.();
  await db.transaction("rw", db.settings, db.targets, async () => {
    if (await db.settings.get("me")) return;
    const settings: Settings = { id: "me", goals: PRESETS, addActivity: false, createdAt: Date.now() };
    await db.settings.put(settings);
    await db.targets.put(targetRow(todayISO(), PRESETS)!);
  });
}

/** Rechnet alle Tagesarten neu. Gilt ab heute; frühere Tage behalten ihr Ziel. */
export async function writeTargets(goals: Goals) {
  const last = await db.targets.orderBy("from").last();
  const row = targetRow(todayISO(), goals, await latestWeight(), last && (last.types ?? { rest: last, light: last, climb: last, double: last }));
  if (!row) throw new Error("Ziel nicht berechenbar");
  if (JSON.stringify(row.types) !== JSON.stringify(last?.types)) await db.targets.put(row);
}

/** Speichert das Ziel einer Tagesart und, falls geändert, das heutige Gewicht. */
export async function saveGoal(type: DayType, goal: GoalConfig, kg?: number) {
  await db.transaction("rw", db.settings, db.targets, db.measurements, async () => {
    if (kg !== undefined && kg !== (await latestWeight()))
      await db.measurements.put({ ...(await db.measurements.get(todayISO())), date: todayISO(), weight: kg });
    const settings = await db.settings.get("me");
    if (!settings || !targetsFrom(goal, kg ?? (await latestWeight()))) throw new Error("Ziel nicht berechenbar");
    const goals = { ...settings.goals, [type]: goal };
    await db.settings.update("me", { goals });
    await writeTargets(goals);
  });
}

/** Nach einer Messung: Eiweiß pro kg an das neueste Gewicht anpassen. */
export async function refreshTargets() {
  const goals = (await db.settings.get("me"))?.goals;
  if (goals && DAY_TYPES.some((t) => goals[t].mode === "kg")) await writeTargets(goals);
}

/** Ziel und Budget eines Tages. Bei "fit" gilt der Pausetag plus Verbrauch der hochgeladenen Trainings, als Kohlenhydrate. */
export function dayGoal(rows: TargetRow[], date: ISODate, chosen: Day["type"] | undefined, activities: Activity[], settings: Settings) {
  const kcal = (list: Activity[]) => list.reduce((a, x) => a + x.kcal, 0);
  const fit = activities.filter((a) => a.fit);
  const auto = chosen === "fit" && fit.length > 0;
  const type: DayType | "fit" = auto ? "fit" : chosen === "fit" ? "rest" : (chosen ?? "rest");
  /** Selbst gewählt? Sonst gilt der Pausetag nur als Vorgabe. */
  const picked = auto || (!!chosen && chosen !== "fit");
  const base = targetFor(rows, date, type === "fit" ? "rest" : type);
  if (!base) return undefined;
  const training = auto ? kcal(fit) : 0;
  const target = { ...base, kcal: base.kcal + training, carbs: base.carbs + Math.round(training / KCAL_PER_G.carbs) };
  const sport = countsSport(settings, base.typed) ? kcal(auto ? activities.filter((a) => !a.fit) : activities) : 0;
  return { type, picked, hasFit: fit.length > 0, base, training, target, sport, budget: target.kcal + sport };
}
