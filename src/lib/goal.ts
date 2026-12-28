import { todayISO } from "./dates";
import { db, latestWeight, type Settings } from "./db";
import { DEFAULT_GOAL, targetsFrom, type GoalConfig, type Targets } from "./nutrition";

/** Neues Ziel gilt ab heute; frühere Tage behalten ihres. */
const saveTargets = (t: Targets) => db.targets.put({ from: todayISO(), ...t });

/** Legt beim ersten Start die Startwerte an. Vorhandene Daten bleiben unberührt. */
export async function ensureDefaults() {
  void navigator.storage?.persist?.();
  await db.transaction("rw", db.settings, db.targets, async () => {
    if (await db.settings.get("me")) return;
    const settings: Settings = { id: "me", goal: DEFAULT_GOAL, addActivity: true, createdAt: Date.now() };
    await db.settings.put(settings);
    await saveTargets(targetsFrom(DEFAULT_GOAL)!);
  });
}

/** Speichert Ziel und, falls geändert, das heutige Gewicht. */
export async function saveGoal(goal: GoalConfig, kg?: number) {
  await db.transaction("rw", db.settings, db.targets, db.measurements, async () => {
    if (kg !== undefined && kg !== (await latestWeight()))
      await db.measurements.put({ ...(await db.measurements.get(todayISO())), date: todayISO(), weight: kg });
    const targets = targetsFrom(goal, kg ?? (await latestWeight()));
    if (!targets) throw new Error("Ziel nicht berechenbar");
    await db.settings.update("me", { goal });
    await saveTargets(targets);
  });
}

/** Nach einer Messung: Eiweiß pro kg an das neueste Gewicht anpassen. */
export async function refreshTargets() {
  const goal = (await db.settings.get("me"))?.goal;
  if (goal?.mode !== "kg") return;
  const targets = targetsFrom(goal, await latestWeight());
  const current = await db.targets.orderBy("from").last();
  if (targets && targets.protein !== current?.protein) await saveTargets(targets);
}
