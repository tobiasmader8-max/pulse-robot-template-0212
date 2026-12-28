import { todayISO } from "./dates";
import { db, latestWeight } from "./db";
import { calcTargets, type Profile, type Targets } from "./nutrition";

/** Neues Ziel gilt ab heute; frühere Tage behalten ihres. */
export const saveTargets = (t: Targets) =>
  db.targets.put({ from: todayISO(), kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat });

/** Nach Gewichts- oder Profiländerung neu rechnen, sofern das Ziel nicht von Hand gesetzt ist. */
export async function refreshTargets() {
  const s = await db.settings.get("me");
  const kg = await latestWeight();
  if (!s || s.manualTargets || !kg) return;
  const { targets } = calcTargets(s.profile, kg);
  const current = await db.targets.orderBy("from").last();
  if (current?.kcal !== targets.kcal || current.protein !== targets.protein) await saveTargets(targets);
}

export function profileProblem(p: Partial<Profile>, kg: number | undefined, year = new Date().getFullYear()): string | undefined {
  if (!p.birthYear || !Number.isInteger(p.birthYear) || year - p.birthYear < 14 || year - p.birthYear > 110) return "Bitte ein Geburtsjahr eingeben, das zu einem Alter von 14 bis 110 passt";
  if (!p.height || p.height < 120 || p.height > 230) return "Bitte eine Größe zwischen 120 und 230 cm eingeben";
  if (!kg || kg < 30 || kg > 350) return "Bitte ein Gewicht zwischen 30 und 350 kg eingeben";
  if (p.goal !== "maintain") {
    if (!p.goalWeight || p.goalWeight < 30 || p.goalWeight > 350) return "Bitte ein Zielgewicht zwischen 30 und 350 kg eingeben";
    if (p.goal === "lose" && p.goalWeight >= kg) return "Zum Abnehmen muss das Zielgewicht unter deinem Gewicht liegen";
    if (p.goal === "gain" && p.goalWeight <= kg) return "Zum Zunehmen muss das Zielgewicht über deinem Gewicht liegen";
  }
  return undefined;
}
