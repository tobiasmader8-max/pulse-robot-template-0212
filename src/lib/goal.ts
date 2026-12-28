import { todayISO } from "./dates";
import { db, latestWeight, type Settings } from "./db";
import { DAY_TYPES, PRESETS, targetRow, targetsFrom, type DayType, type GoalConfig, type Goals } from "./nutrition";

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
