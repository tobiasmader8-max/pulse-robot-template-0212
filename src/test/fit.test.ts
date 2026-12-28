import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { exportJson, parseBackup } from "@/lib/backup";
import { db, type Activity, type Settings } from "@/lib/db";
import { activeKcal, fileFromText, readTrainings } from "@/lib/fit";
import { dayGoal, ensureDefaults } from "@/lib/goal";
import { PRESETS, targetRow } from "@/lib/nutrition";

// Mit Garmins FIT SDK erzeugt: Bouldern, 120 Minuten, 734 kcal
const CLIMB = "DgLnUoYBAAAuRklU9JhAAAAAAAQAAQIBAoQEBIYDBIwABAEAiEKVRQEAAABBAAAUAAL9BIYDAQIBiEKVRWQBiUKVRWUBikKVRWYBi0KVRWcBjEKVRWgBjUKVRWkBjkKVRWoBj0KVRWsBkEKVRWwBkUKVRW0BkkKVRW4Bk0KVRW8BlEKVRXABlUKVRXEBlkKVRXIBl0KVRXMBmEKVRXQBmUKVRXUBmkKVRXYBm0KVRXcBnEKVRXgBnUKVRXkBnkKVRXoBn0KVRXsBoEKVRXwBoUKVRX0BokKVRX4Bo0KVRX8BpEKVRYABpUKVRYEBpkKVRYIBp0KVRYMBqEKVRYQBqUKVRYUBqkKVRYYBq0KVRYcBrEKVRYgBrUKVRYkBrkKVRYoBr0KVRYsBsEKVRYwBsUKVRY0BskKVRY4Bs0KVRY8BtEKVRZABtUKVRZEBtkKVRZIBt0KVRZMBuEKVRZQBuUKVRZVCAAASAAf9BIYCBIYFAQIGAQIHBIYIBIYLAoQCiEKVRYhClUUfRcAEdwAA3W0A3gJhqA==";
const ZIP = "UEsDBAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAQAAAAMTIzX0FDVElWSVRZLmZpdBWQR07VYRxFf/fjQ0hIGBjm7sA1wE0uCVPjBkxsdJQmFmzPv5RH5wJK7ygqCFiYsRGdugGnJPoGZ3Jm59SnPzcKRFxvbrn5d6kxIiIHElIp56IqlyMjRmghIpoiGiJd5qIKCRV5G6O07mCM1l2M07qHMq37mKDViklabZii1Y5pWh2YodWJWVpdmKPVjXlaPTCtB1ig9RCLtHqxRKsP72j14z2tASzTGsQKrUdYpTWENVqPsU7rCTZoPcUmrWfYojWMbVrPsUPrBXb/J7zEHq1X2Kf1Gge0SvhA6w0+0ipwSOstPtEawWdao/hCawxHtMZxTKuMr7QmcEJrEqe0pnBGaxrfaM3gO61Z/KA1h5+05nFOy4y4GjWXuUi5qEa6glSTi9pc1KVSqmyscE0XeTDiV2f8TrcO/gFQSwECAAAAAAAACAAAAAAAAAAAADkBAACWAQAAEAAAAAAAAAAAAAAAAAAAAAAAMTIzX0FDVElWSVRZLmZpdFBLBQYAAAAAAQABAD4AAABnAQAAAAA=";
const GZIP = "H4sIAAAAAAAAAxWQR07VYRxFf/fjQ0hIGBjm7sA1wE0uCVPjBkxsdJQmFmzPv5RH5wJK7ygqCFiYsRGdugGnJPoGZ3Jm59SnPzcKRFxvbrn5d6kxIiIHElIp56IqlyMjRmghIpoiGiJd5qIKCRV5G6O07mCM1l2M07qHMq37mKDViklabZii1Y5pWh2YodWJWVpdmKPVjXlaPTCtB1ig9RCLtHqxRKsP72j14z2tASzTGsQKrUdYpTWENVqPsU7rCTZoPcUmrWfYojWMbVrPsUPrBXb/J7zEHq1X2Kf1Gge0SvhA6w0+0ipwSOstPtEawWdao/hCawxHtMZxTKuMr7QmcEJrEqe0pnBGaxrfaM3gO61Z/KA1h5+05nFOy4y4GjWXuUi5qEa6glSTi9pc1KVSqmyscE0XeTDiV2f8TrcO/gFKDOqBlgEAAA==";
const TWO = "DgLnUqkBAAAuRklUtsBAAAAAAAQAAQIBAoQEBIYDBIwABAEAiEKVRQEAAABBAAAUAAL9BIYDAQIBiEKVRWQBiUKVRWUBikKVRWYBi0KVRWcBjEKVRWgBjUKVRWkBjkKVRWoBj0KVRWsBkEKVRWwBkUKVRW0BkkKVRW4Bk0KVRW8BlEKVRXABlUKVRXEBlkKVRXIBl0KVRXMBmEKVRXQBmUKVRXUBmkKVRXYBm0KVRXcBnEKVRXgBnUKVRXkBnkKVRXoBn0KVRXsBoEKVRXwBoUKVRX0BokKVRX4Bo0KVRX8BpEKVRYABpUKVRYEBpkKVRYIBp0KVRYMBqEKVRYQBqUKVRYUBqkKVRYYBq0KVRYcBrEKVRYgBrUKVRYkBrkKVRYoBr0KVRYsBsEKVRYwBsUKVRY0BskKVRY4Bs0KVRY8BtEKVRZABtUKVRZEBtkKVRZIBt0KVRZMBuEKVRZQBuUKVRZVCAAASAAX9BIYCBIYFAQIIBIYLAoQCiEKVRYhClUUBgO42AFgCQwAAEgAE/QSGAgSGBQECCASGA4hClUUoUpVFA2DqAAADiEKVRRBWlUUCQHcbADDc";
const MIX = "DgLnUuoAAAAuRklU4iVAAAAAAAQAAQIBAoQEBIYDBIwABAEAIOeURQEAAABBAAASAAf9BIYCBIYFAQIGAQJuBgcIBIYLAoQBIOeURSDnlEUKFEtyYWZ0AIDuNgA3AkIAABIABv0EhgIEhgUBAgYBAggEhgsChAIg55RFwPaURQAAgO42ADcCQwAAEgAH/QSGAgSGBQECBgECbgkHCASGCwKEAyDnlEVgBpVFCgBGcmVpc3RpbACA7jYANwIDIOeURQAWlUUFEUZyZWlzdGlsAIDuNgA3AgIg55RFoCWVRR9FgO42ADcCAiDnlEVANZVFBBSA7jYANwLz9A==";
const CUTS = "DgLnUugAAAAuRklUY/xAAAAAAAQAAQIBAoQEBIYDBIwABAEAIOeURQEAAABBAAAUAAL9BIYDAQIBIOeURWQBIeeURWQBIueURWRCAAASAAb9BIYCBIYFAQIGAQIIBIYLAoQCIOeURSDnlEUCB4DuNgBYAkMAABIAB/0EhgIEhgUBAgYBAggEhgsChBQChAMg55RFwPaURQIGgO42AFgCyAACIOeURWAGlUULAIDuNgBYAgIg55RFABaVRREAgO42AFgCAiDnlEWgJZVFAQCA7jYAWAICIOeURUA1lUUKFIDuNgBYAgIg55RF4ESVRQAAgO42AFgCt84=";
const WATT = "DgLnUm4AAAAuRklU67ZAAAAAAAQAAQIBAoQEBIYDBIwABAEAIOeURQEAAABBAAAUAAP9BIYDAQIHAoQBIOeURWS0AAEh55RFZLQAASLnlEVktABCAAASAAb9BIYCBIYFAQIGAQIIBIYLAoQCIOeURSDnlEUCB4DuNgBYAhdv";
const file = (b64: string, cut?: number) => new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).slice(0, cut)]);

describe("FIT-Dateien", () => {
  it("liest die Zusammenfassung, auch aus ZIP und GZIP", async () => {
    for (const f of [CLIMB, ZIP, GZIP])
      expect(await readTrainings(file(f))).toEqual([expect.objectContaining({ name: "Bouldern", minutes: 120, kcal: 734, start: Date.UTC(2026, 11, 28, 16, 30) })]);
  });
  it("liest mehrere Trainings, ohne Wechselzone, und erfindet keine Kalorien", async () => {
    expect((await readTrainings(file(TWO))).map((t) => [t.name, t.kcal])).toEqual([["Laufen", 600], ["Radfahren", undefined]]);
  });
  it("zieht bei Freistil und Krafttraining 40 % vom Gesamtwert ab", async () => {
    expect((await readTrainings(file(MIX))).map((t) => [t.name, t.cut])).toEqual([
      ["Krafttraining", 40], ["Freistil", 40], ["Freistil", 40], ["Schwimmen", 0], ["Bouldern", 0], ["Krafttraining", 40]]);
  });
  it("rechnet Radfahren ohne Watt und Gehen anteilig, danach ohne Ruheverbrauch", async () => {
    // Je 60 Minuten und 600 kcal bei 60 kg
    expect((await readTrainings(file(CUTS))).map((t) => [t.name, activeKcal(t, 60)])).toEqual([
      ["Radfahren", 435], ["Radfahren drinnen", 540], ["Gehen", 465], ["Wandern", 540], ["Laufen", 540], ["Krafttraining", 300], ["Freistil", 300]]);
    expect((await readTrainings(file(WATT)))[0].cut).toBe(0);
  });
  it("liest Base64-Text mit Zeilenumbrüchen, wie ihn Kurzbefehle erzeugen", async () => {
    for (const f of [CLIMB, ZIP])
      expect((await readTrainings(fileFromText(`${f.replace(/.{76}/g, "$&\r\n")}\n`)!))[0].name).toBe("Bouldern");
    for (const t of ["", "Eine Pizza hat 1.050 kcal", "2026-12-28-klettern.fit", "https://example.com/abcdefghijkl"]) expect(fileFromText(t)).toBeUndefined();
  });
  it("lehnt fremde und abgeschnittene Dateien ab", async () => {
    await expect(readTrainings(new Blob(["Hallo, das ist keine FIT-Datei"]))).rejects.toThrow();
    await expect(readTrainings(file(CLIMB, 200))).rejects.toThrow();
    await expect(readTrainings(new Blob([]))).rejects.toThrow();
  });
  it("zieht den Ruheverbrauch ab", () => {
    const t = { start: 0, date: "2026-12-28", name: "x", minutes: 120, kcal: 734, cut: 0 };
    expect(activeKcal(t, 66.8)).toBe(600);
    expect(activeKcal({ ...t, kcal: undefined }, 66.8)).toBeUndefined();
  });
});

describe("Tagesziel aus Training", () => {
  const rows = [targetRow("2026-01-01", PRESETS)!];
  const s = { addActivity: false } as Settings;
  const act = (id: string, kcal: number, fit?: boolean): Activity => ({ id, date: "2026-12-28", name: id, kcal, createdAt: 1, fit });
  it("rechnet Pausetag plus Training, als Kohlenhydrate", () => {
    const g = dayGoal(rows, "2026-12-28", "fit", [act("a", 400, true), act("b", 200, true), act("c", 100)], s)!;
    expect(g).toMatchObject({ type: "fit", training: 600, budget: 3045, sport: 0, target: { kcal: 3045, carbs: 450, protein: 120, fat: 85 } });
    expect(dayGoal(rows, "2026-12-28", "fit", [act("a", 400, true), act("c", 100)], { ...s, addActivity: true })!.budget).toBe(2945);
  });
  it("lässt sich mit einer Tagesart überstimmen und fällt ohne Training auf den Pausetag zurück", () => {
    expect(dayGoal(rows, "2026-12-28", "climb", [act("a", 400, true)], s)).toMatchObject({ type: "climb", hasFit: true, training: 0, budget: 2705 });
    expect(dayGoal(rows, "2026-12-28", "fit", [act("c", 100)], s)).toMatchObject({ type: "rest", hasFit: false, budget: 2445 });
  });
  it("übersteht Export und Import", async () => {
    await ensureDefaults();
    await db.activities.put(act("fit:1", 400, true));
    await db.days.put({ date: "2026-12-28", type: "fit" });
    const back = parseBackup(await exportJson())!;
    expect(back.days).toEqual([{ date: "2026-12-28", type: "fit" }]);
    expect(back.activities[0].fit).toBe(true);
  });
});
