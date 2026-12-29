import { useSyncExternalStore } from "react";
import { relativeDay, type ISODate } from "@/lib/dates";
import { addEntries, db, MEAL_LABEL, mealByTime, type Item, type Meal } from "@/lib/db";
import { notSaved, undoable } from "@/lib/notify";

/** Was seit dem Öffnen von „Hinzufügen“ eingetragen wurde. Das Tagebuch hebt es danach einmal hervor. */
let batch: string[] = [];
const listeners = new Set<() => void>();
const setBatch = (next: string[]) => { batch = next; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const getBatch = () => batch;
export const clearBatch = () => { if (batch.length) setBatch([]); };
export const useBatch = () => useSyncExternalStore(subscribe, getBatch);

export type Tab = "recent" | "favorite" | "own" | "recipes";
/** Suchtext und Reiter je Besuch, damit Zurück die Liste so zeigt, wie sie war. „default“ heißt: direkt über die Adresse geöffnet. */
export const drafts = new Map<string, { q: string; tab: Tab }>();

/** Die zuletzt selbst gewählte Mahlzeit gilt eine halbe Stunde weiter, danach entscheidet wieder die Uhrzeit. */
let chosen: { meal: Meal; at: number } | undefined;
export const rememberMeal = (meal: Meal) => { chosen = { meal, at: Date.now() }; };
export const defaultMeal = (now = Date.now()): Meal => (chosen && now - chosen.at < 30 * 60_000 ? chosen.meal : mealByTime());

/** Trägt ein, sagt wohin, und bietet Rückgängig an. false: nicht gespeichert. */
export async function logItems(items: Item[], { date, meal, today }: { date: ISODate; meal: Meal; today: ISODate }, name = items.length === 1 ? items[0].name : `${items.length} Lebensmittel`) {
  try {
    const ids = await addEntries(items, date, meal);
    rememberMeal(meal);
    // Der gesuchte Eintrag ist drin, die nächste Suche beginnt leer.
    for (const d of drafts.values()) d.q = "";
    setBatch([...batch, ...ids]);
    undoable(`${name} eingetragen: ${MEAL_LABEL[meal]}${date === today ? "" : `, ${relativeDay(date, today)}`}`, async () => {
      await db.entries.bulkDelete(ids);
      setBatch(batch.filter((id) => !ids.includes(id)));
    });
    return true;
  } catch {
    notSaved();
    return false;
  }
}
