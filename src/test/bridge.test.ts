import "fake-indexeddb/auto";
import { format } from "date-fns";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportJson, importBackup, parseBackup } from "@/lib/backup";
import { pair, pull, replacedBy, unpair, validCode } from "@/lib/bridge";
import { addDays, todayISO } from "@/lib/dates";
import { db, isShort, setDay } from "@/lib/db";
import { dayGoal, ensureDefaults } from "@/lib/goal";

const CODE = "abcdefghijklmnopqrstuv-_";
/** Genau so packt Pulswerk ein (src/lib/bridge.ts dort). */
const digest = (t: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
async function seal(code: string, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), key = await crypto.subtle.importKey("raw", await digest(`bruecke schluessel ${code}`), "AES-GCM", false, ["encrypt"]);
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text)), out = new Uint8Array(12 + body.byteLength);
  out.set(iv); out.set(new Uint8Array(body), 12);
  return out;
}
const start = Math.floor(new Date(2026, 11, 30, 17).getTime() / 1000), date = format(start * 1000, "yyyy-MM-dd");
const climb = { id: "s-1", start, name: "Klettern", sport: "climb", minutes: 60, kcal: 700 }, run = { id: "s-2", start: start + 7200, name: "Laufen", sport: "run", minutes: 30, kcal: 400 };
let offer: unknown = [], weights: unknown;
const address = async () => [...new Uint8Array(await digest(`bruecke adresse ${CODE}`))].map((b) => b.toString(16).padStart(2, "0")).join("");
const names = async () => (await db.activities.orderBy("id").toArray()).map((a) => [a.id, a.name, a.kcal]);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaults();
  await db.measurements.put({ date: "2026-12-01", weight: 80 });
  offer = [climb];
  weights = undefined;
  vi.stubGlobal("fetch", async (url: string) => (url.endsWith(await address()) ? new Response(await seal(CODE, JSON.stringify({ v: 1, trainings: offer, weights }))) : new Response(null, { status: 404 })));
});

describe("Verbindung zu Pulswerk", () => {
  it("koppelt nur mit dem richtigen Code", async () => {
    expect([validCode(CODE), validCode("kurz"), validCode(`${CODE}x`)]).toEqual([true, false, false]);
    expect(await pair("xxxxxxxxxxxxxxxxxxxxxxxx")).toBe("unbekannt");
    expect((await db.settings.get("me"))?.bridge).toBeUndefined();
    expect(await pull()).toEqual([]);
    expect(await pair(CODE)).toBe("ok");
  });
  it("trägt ohne Ruheverbrauch ein und holt Gelöschtes nicht zurück", async () => {
    await pair(CODE);
    // 700 kcal, davon 40 % ab, dazu 80 kcal Ruheverbrauch in der Stunde.
    expect(await names()).toEqual([["puls:s-1", "Klettern", 340]]);
    const settings = (await db.settings.get("me"))!, rows = await db.targets.toArray(), day = await db.activities.where("date").equals(date).toArray();
    expect(dayGoal(rows.map((r) => ({ ...r, from: "2026-01-01" })), date, undefined, day, settings)).toMatchObject({ sport: 0, training: 0 });
    offer = [climb, run];
    expect(await pull()).toEqual(["Laufen"]);
    await db.activities.delete("puls:s-1");
    expect(await pull()).toEqual([]);
    // Geändertes wird nachgebessert, aber nur, wo es den Eintrag noch gibt.
    offer = [{ ...climb, kcal: 800 }, { ...run, name: "Trailrunning" }];
    expect(await pull()).toEqual([]);
    expect(await names()).toEqual([["puls:s-2", "Trailrunning", 360]]);
  });
  it("stellt den Tag auf Pausetag plus Training um, bis man ihn selbst ändert", async () => {
    const today = todayISO(), yesterday = addDays(today, -1), at = (d: string) => new Date(`${d}T12:00:00`).getTime() / 1000;
    const type = async (d: string) => (await db.days.get(d))?.type;
    const goal = async (d: string) => dayGoal([{ ...(await db.targets.toArray())[0], from: "2026-01-01" }], d, await type(d), await db.activities.where("date").equals(d).toArray(), (await db.settings.get("me"))!);
    await setDay(yesterday, { type: "climb", incomplete: true });
    const old = { ...climb, id: "alt", start: at(yesterday) }, now = { ...climb, id: "neu", start: at(today) };
    // Beim ersten Koppeln kommt die ganze Vorgeschichte: Nur heute wird umgestellt.
    offer = [old, now];
    await pair(CODE);
    expect([await type(yesterday), await type(today)]).toEqual(["climb", "fit"]);
    expect(await goal(today)).toMatchObject({ type: "fit", training: 340, budget: (await goal(today))!.base.kcal + 340 });
    expect((await goal(yesterday))!.hasFit).toBe(true);
    // Danach zählt jedes neue Training, auch wenn es erst am nächsten Tag ankommt.
    offer = [old, now, { ...run, start: at(yesterday) + 7200 }];
    await pull();
    expect(await db.days.get(yesterday)).toEqual({ date: yesterday, type: "fit", incomplete: true });
    expect((await goal(yesterday))!.training).toBe(700);
    // Von Hand Geändertes bleibt, auch wenn Pulswerk das Training nachbessert.
    await setDay(today, { type: "light" });
    offer = [old, { ...now, kcal: 800 }];
    await pull();
    expect(await type(today)).toBe("light");
    await setDay(today, { type: "fit" });
    expect((await goal(today))!.training).toBe(400);
  });
  it("holt für schon übernommene Trainings die Umstellung heute nach", async () => {
    const today = todayISO();
    offer = [];
    await pair(CODE);
    await db.activities.bulkPut([today, "2026-11-02"].map((d) => ({ id: `puls:${d}`, date: d, name: "Klettern", minutes: 60, kcal: 300, createdAt: 1 })));
    await pull();
    expect(await db.days.toArray()).toEqual([{ date: today, type: "fit" }]);
    expect((await db.activities.toArray()).every((a) => a.fit)).toBe(true);
    await setDay(today, { type: "rest" });
    await pull();
    expect((await db.days.get(today))?.type).toBe("rest");
  });
  it("zählt kurze Einheiten mit, meldet sie aber nicht", async () => {
    const today = todayISO(), at = new Date(`${today}T12:00:00`).getTime() / 1000;
    offer = [];
    await pair(CODE);
    offer = [{ ...run, id: "k", minutes: 14, start: at }, { ...run, id: "l", minutes: 15, start: at + 7200 }];
    expect(await pull()).toEqual(["Laufen"]);
    const day = await db.activities.toArray();
    expect(day.map(isShort)).toEqual([true, false]);
    expect(dayGoal([{ ...(await db.targets.toArray())[0], from: "2026-01-01" }], today, "fit", day, (await db.settings.get("me"))!)!.training).toBe(day[0].kcal + day[1].kcal);
    expect(isShort({ minutes: 10 })).toBe(false);
  });
  it("zählt dasselbe Training aus einer FIT-Datei nicht doppelt", async () => {
    const fit = { id: "fit:1", date, name: "Freistil", minutes: 58, kcal: 300, createdAt: start * 1000 + 40_000, fit: true };
    await db.activities.put(fit);
    offer = [climb, run];
    await pair(CODE);
    expect((await names()).map((n) => n[0])).toEqual(["fit:1", "puls:s-2"]);
    expect(replacedBy([{ ...fit, createdAt: run.start * 1000 }], await db.activities.toArray())).toEqual(["puls:s-2"]);
  });
  it("übernimmt nichts Unlesbares und bleibt beim alten Stand", async () => {
    await pair(CODE);
    offer = [{ ...run, minutes: -5 }];
    await expect(pull()).rejects.toThrow();
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(60)));
    await expect(pull()).rejects.toThrow();
    expect(await names()).toHaveLength(1);
  });
  it("übernimmt das Gewicht, ändert und löscht es mit", async () => {
    const today = todayISO(), before = addDays(today, -3), old = addDays(today, -5), all = async () => Object.fromEntries((await db.measurements.toArray()).filter((m) => m.date >= old).map((m) => [m.date, m.weight]));
    await db.measurements.bulkPut([{ date: old, weight: 81 }, { date: today, weight: 82, waist: 84 }]);
    offer = [];
    weights = [{ date: old, kg: 79 }, { date: before, kg: 78.5 }, { date: today, kg: 78.2 }];
    await pair(CODE);
    // Der frühere Tag war hier schon eingetragen und bleibt.
    expect(await all()).toEqual({ [old]: 81, [before]: 78.5, [today]: 78.2 });
    expect((await db.measurements.get(today))?.waist).toBe(84);
    expect(await pull()).toEqual([]);
    weights = [{ date: old, kg: 79 }, { date: today, kg: 78 }];
    expect(await pull()).toEqual(["Gewicht"]);
    expect(await all()).toEqual({ [old]: 81, [today]: 78 });
    // Hier Gelöschtes kommt nicht zurück, und eine Fassung ohne Gewicht löscht nichts.
    await db.measurements.delete(today);
    expect(await pull()).toEqual([]);
    weights = undefined;
    await pull();
    expect(await all()).toEqual({ [old]: 81 });
    weights = [{ date: "quatsch", kg: 80 }];
    await expect(pull()).rejects.toThrow();
  });
  it("hält den Code aus dem Backup heraus und bleibt nach dem Einspielen verbunden", async () => {
    await pair(CODE);
    const text = await exportJson();
    expect(text).not.toContain(CODE);
    offer = [climb, run];
    await pull();
    await importBackup(parseBackup(text)!);
    expect(await names()).toHaveLength(1);
    expect(await pull()).toEqual(["Laufen"]);
    await unpair();
    expect((await db.settings.get("me"))?.bridge).toBeUndefined();
  });
});
