import { format } from "date-fns";
import { addDays, isISODate, todayISO } from "./dates";
import { db, isShort, latestWeight, setDay, type Activity } from "./db";
import { activeKcal, CUT } from "./fit";
import { refreshTargets } from "./goal";

/** Holt Aktivitäten und Gewicht aus Pulswerk. Zurück gehen Antworten für das Tagebuch dort, siehe feed.ts. Sie liegen verschlüsselt in einem Zwischenspeicher, weil die beiden Apps auf dem iPhone nicht an die Daten der anderen kommen. */
export const BRIDGE = "https://training-bruecke.netlify.app/v1/";
export type Bridge = { code: string; /** Was schon übernommen wurde und in welcher Fassung. Gelöschtes kommt so nicht zurück. */ seen: Record<string, string>; last?: number; /** Fingerabdruck der zuletzt geschickten Antworten. */ fed?: string };

type Training = { id: string; /** Sekunden */ start: number; name: string; sport: string; minutes: number; /** Gesamtverbrauch */ kcal: number; power?: boolean };
type Weight = { date: string; kg: number };
type Packet = { trainings: Training[]; /** Fehlt bei älteren Fassungen von Pulswerk. */ weights?: Weight[] };
/** Erst bei Bedarf geladen, damit das Tagebuch nicht später erscheint. */
async function check(raw: unknown): Promise<Packet> {
  const { z } = await import("zod");
  return z.object({
    v: z.literal(1),
    trainings: z.array(z.object({
      id: z.string().max(100), start: z.number().positive().max(1e11), name: z.string().min(1).max(100), sport: z.string().max(30),
      minutes: z.number().nonnegative().max(2880), kcal: z.number().nonnegative().max(20_000), power: z.boolean().optional(),
    })).max(500),
    weights: z.array(z.object({ date: z.string().refine(isISODate), kg: z.number().min(30).max(250) })).max(400).optional(),
  }).parse(raw) as Packet;
}

const digest = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
/** Jede Richtung hat ihre eigene Adresse. */
export const addressOf = async (code: string, way: "adresse" | "essen" = "adresse") => [...new Uint8Array(await digest(`bruecke ${way} ${code}`))].map((b) => b.toString(16).padStart(2, "0")).join("");
export async function unseal(code: string, data: ArrayBuffer) {
  const key = await crypto.subtle.importKey("raw", await digest(`bruecke schluessel ${code}`), "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12)));
}
export async function seal(code: string, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), key = await crypto.subtle.importKey("raw", await digest(`bruecke schluessel ${code}`), "AES-GCM", false, ["encrypt"]);
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text)), out = new Uint8Array(12 + body.byteLength);
  out.set(iv);
  out.set(new Uint8Array(body), 12);
  return out;
}
let answered = "";
/** Lag unter diesem Code seit dem Öffnen ein Paket? Trennt Pulswerk, geht nichts mehr dorthin. */
export const alive = (code: string) => answered === code;
export const validCode = (code: string) => /^[\w-]{24}$/.test(code);

/** Null heißt: Unter diesem Code liegt nichts. */
async function load(code: string): Promise<Packet | null> {
  const r = await fetch(BRIDGE + (await addressOf(code)), { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (r.status === 404) {
    answered = "";
    return null;
  }
  if (!r.ok) throw new Error(`Zwischenspeicher: ${r.status}`);
  answered = code;
  return check(JSON.parse(await unseal(code, await r.arrayBuffer())));
}

/** Derselbe Abzug wie bei FIT-Dateien. Klettern zeichnet der Strap als freies Training auf, darum zählt es hier dazu. */
const cutOf = (t: Training) => (t.sport === "climb" || t.sport === "strength" ? CUT.freeOrStrength : (t.sport === "bike" || t.sport === "spin") && !t.power ? CUT.cycling : t.sport === "walk" ? CUT.walking : 0);
export const PREFIX = "puls:";
const fromBridge = (a: Activity) => a.id.startsWith(PREFIX);
/** Dasselbe Training aus zwei Quellen: mindestens die Hälfte des kürzeren liegt im anderen. Von Hand Eingetragenes hat keine Uhrzeit. */
const same = (a: Activity, b: Activity) => {
  const long = (x: Activity) => Math.max(1, x.minutes ?? 0) * 60_000;
  return Math.min(a.createdAt + long(a), b.createdAt + long(b)) - Math.max(a.createdAt, b.createdAt) >= Math.min(long(a), long(b)) / 2;
};
/** Einträge aus Pulswerk, die eine FIT-Datei ersetzt. */
export const replacedBy = (fit: Activity[], all: Activity[]) => all.filter((a) => fromBridge(a) && fit.some((f) => same(a, f))).map((a) => a.id);

const WEIGHT = "gewicht:";
/**
 * Übernimmt neue und geänderte Gewichte. Beim ersten Mal bleibt stehen, was hier für einen früheren Tag schon eingetragen ist.
 * In Pulswerk Gelöschtes verschwindet auch hier, solange es niemand geändert hat.
 */
async function storeWeights(list: Weight[], seen: Record<string, string>) {
  let news = false, changed = false;
  const today = todayISO(), there = new Set(list.map((w) => w.date));
  for (const { date, kg } of list) {
    const key = WEIGHT + date, known = seen[key], here = await db.measurements.get(date);
    if (known === String(kg)) continue;
    seen[key] = String(kg);
    if (here?.weight === kg || (known === undefined && here?.weight !== undefined && date !== today)) continue;
    await db.measurements.put({ ...here, date, weight: kg });
    news = changed = true;
  }
  for (const key of Object.keys(seen).filter((k) => k.startsWith(WEIGHT))) {
    const date = key.slice(WEIGHT.length);
    // Pulswerk schickt nur das letzte Jahr. Was älter ist, fehlt dort nicht, weil es gelöscht wäre.
    if (there.has(date) || date <= addDays(today, -360)) continue;
    const { weight, ...rest } = (await db.measurements.get(date)) ?? { date };
    if (weight !== undefined && String(weight) === seen[key]) {
      if (Object.keys(rest).length > 1) await db.measurements.put(rest); else await db.measurements.delete(date);
      changed = true;
    }
    delete seen[key];
  }
  return { news, changed };
}

/**
 * Zählt ein Training wie eines aus einer FIT-Datei und stellt seinen Tag darauf um: Pausetag plus Verbrauch.
 * switchDay ist aus, wenn die ganze Vorgeschichte auf einmal kommt: Frühere Tage behalten dann Tagesart und Ziel.
 */
async function count(a: Activity, switchDay: boolean) {
  if (!switchDay && (await db.days.get(a.date))?.type === "fit") return void (await db.activities.put(a));
  await db.activities.put({ ...a, fit: true });
  if (switchDay && a.kcal > 0) await setDay(a.date, { type: "fit" });
}

/** Trägt Neues ein und bessert Geändertes nach. Liefert die Namen der neuen Einträge. */
async function store(code: string, { trainings, weights }: Packet): Promise<string[]> {
  let changed = false;
  const names = await db.transaction("rw", db.activities, db.settings, db.measurements, db.days, async () => {
    const bridge = (await db.settings.get("me"))?.bridge;
    if (bridge?.code !== code) return [];
    const added: string[] = [], seen = { ...bridge.seen };
    if (weights) {
      const w = await storeWeights(weights, seen);
      changed = w.changed;
      if (w.news) added.push("Gewicht");
    }
    const kg = (await latestWeight()) ?? 75, today = todayISO(), first = !bridge.last;
    // Frühere Fassungen haben Einträge aus Pulswerk noch nicht als Training markiert.
    for (const a of await db.activities.where("id").startsWith(PREFIX).filter((x) => !x.fit).toArray()) await count(a, a.date === today);
    for (const t of trainings) {
      const id = PREFIX + t.id, version = [t.name, t.start, t.minutes, t.kcal].join("|"), known = seen[t.id];
      if (known === version) continue;
      seen[t.id] = version;
      const at = t.start * 1000, row: Activity = { id, date: format(at, "yyyy-MM-dd"), name: t.name, minutes: t.minutes, kcal: activeKcal({ kcal: t.kcal, minutes: t.minutes, cut: cutOf(t) }, kg)!, createdAt: at };
      const here = await db.activities.get(id);
      if (here) await db.activities.put({ ...row, fit: here.fit });
      if (here || known !== undefined) continue;
      const day = await db.activities.where("date").equals(row.date).toArray();
      if (day.some((a) => a.id !== id && (a.fit || fromBridge(a)) && same(a, row))) continue;
      await count(row, !first || row.date === today);
      if (!isShort({ fit: true, minutes: t.minutes })) added.push(t.name);
    }
    await db.settings.update("me", { bridge: { ...bridge, seen, last: Date.now() } });
    return added;
  });
  if (changed) await refreshTargets();
  return names;
}

let running: Promise<string[]> | undefined;
/** Holt ab, was Pulswerk bereitgelegt hat. Ohne Kopplung passiert nichts. */
export const pull = () => (running ??= (async () => {
  const code = (await db.settings.get("me"))?.bridge?.code;
  if (!code) return [];
  const list = await load(code);
  if (!list) throw new Error("Nichts gefunden");
  return store(code, list);
})().finally(() => { running = undefined; }));

/** Koppelt nur, wenn der Code stimmt. */
export async function pair(code: string): Promise<"ok" | "unbekannt"> {
  const list = await load(code);
  if (!list) return "unbekannt";
  await db.settings.update("me", { bridge: { code, seen: {} } });
  await store(code, list);
  return "ok";
}
/** Löscht auch die Antworten im Zwischenspeicher. */
export async function unpair() {
  const code = (await db.settings.get("me"))?.bridge?.code;
  await db.settings.update("me", { bridge: undefined });
  answered = "";
  if (code) await fetch(BRIDGE + (await addressOf(code, "essen")), { method: "DELETE", signal: AbortSignal.timeout(15_000) });
}
