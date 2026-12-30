import { liveQuery } from "dexie";
import { answersOf, sweetDays, type Answers } from "./answers";
import { addressOf, alive, BRIDGE, seal } from "./bridge";
import { addDays, todayISO, type ISODate } from "./dates";
import { db, type Entry } from "./db";
import { dayGoal } from "./goal";

/** So weit zurück vergleicht Pulswerk Tage mit und ohne eine Gewohnheit. */
const DAYS = 90;
export type Feed = { v: 1; days: Record<ISODate, Answers> };

/** Antworten der letzten 90 Tage. Namen von Lebensmitteln stehen nicht darin. */
export async function feedOf(today = todayISO()): Promise<Feed> {
  const from = addDays(today, -DAYS), [entries, recipes, activities, days, targets, settings] = await Promise.all([
    // Vier Wochen mehr, damit auch der erste Tag einen Vergleich hat.
    db.entries.where("date").between(addDays(from, -28), today, true, true).toArray(), db.recipes.toArray(), db.activities.where("date").between(from, today, true, true).toArray(), db.days.toArray(), db.targets.orderBy("from").toArray(), db.settings.get("me"),
  ]);
  const incomplete = new Set(days.filter((d) => d.incomplete).map((d) => d.date)), sweet = sweetDays(entries, incomplete, from), known = new Map(recipes.map((r) => [r.id, r])), byDay = new Map<ISODate, Entry[]>();
  for (const e of entries) if (e.date >= from) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  return { v: 1, days: Object.fromEntries([...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, list]) => {
    const g = settings && dayGoal(targets, date, days.find((d) => d.date === date)?.type, activities.filter((a) => a.date === date), settings);
    return [date, answersOf({ date, entries: list, goal: g && { ...g.target, budget: g.budget }, open: date >= today || incomplete.has(date), sweet: sweet(date) }, known)];
  })) };
}

const hash = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
/** Schickt nur Geändertes. Ohne Einträge bleibt das letzte Paket stehen, sonst löschte ein leeres Gerät die Antworten. */
async function send(feed: Feed) {
  const bridge = (await db.settings.get("me"))?.bridge;
  if (!bridge || !alive(bridge.code) || !Object.keys(feed.days).length) return;
  const text = JSON.stringify(feed), print = await hash(text);
  if (bridge.fed === print) return;
  const r = await fetch(BRIDGE + (await addressOf(bridge.code, "essen")), { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: await seal(bridge.code, text), keepalive: true, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`Zwischenspeicher: ${r.status}`);
  await db.transaction("rw", db.settings, async () => {
    const now = (await db.settings.get("me"))?.bridge;
    if (now?.code === bridge.code) await db.settings.update("me", { bridge: { ...now, fed: print } });
  });
}
let last: Promise<unknown> = Promise.resolve();
/** Nacheinander, damit nie ein älteres Paket ein neueres ersetzt. */
export function feed(): Promise<void> {
  const job = last.catch(() => undefined).then(async () => send(await feedOf()));
  last = job;
  return job;
}

/** Schickt nach jeder Änderung kurz gewartet, und sofort, wenn man die App verlässt. */
export function keepFeeding() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = () => { clearTimeout(timer); void feed().catch(() => undefined); }, soon = () => { clearTimeout(timer); timer = setTimeout(now, 2000); };
  const watch = liveQuery(() => Promise.all([db.entries.toCollection().count(), db.entries.orderBy("date").reverse().limit(60).toArray(), db.days.toArray(), db.activities.count(), db.recipes.toArray()])).subscribe({ next: soon, error: () => undefined });
  const leave = () => { if (document.visibilityState === "hidden") now(); };
  document.addEventListener("visibilitychange", leave);
  return () => { clearTimeout(timer); watch.unsubscribe(); document.removeEventListener("visibilitychange", leave); };
}
