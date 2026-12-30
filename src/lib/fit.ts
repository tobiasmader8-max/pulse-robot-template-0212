import { format } from "date-fns";
import type { ISODate } from "./dates";

/** Liest die Zusammenfassung von Trainings aus FIT-Dateien, auch aus dem ZIP von Garmin Connect. */
export type Training = { start: number; date: ISODate; name: string; minutes: number; /** Gesamtverbrauch laut Gerät */ kcal?: number; /** So viel Prozent zieht die App vom Gesamtverbrauch ab, weil Uhren hier meist zu hoch schätzen. */ cut: number };

/** Radfahren ohne Watt zählt zu 80 bis 85 %, Gehen zu 85 bis 90 %, jeweils die Mitte. */
export const CUT = { freeOrStrength: 40, cycling: 17.5, walking: 12.5 } as const;

const FIT_EPOCH = 631_065_600;
const SESSION = 18, RECORD = 20, RECORD_POWER = 7;
/** Feldnummern der Session laut Garmin-Profil */
const F = { start: 2, sport: 5, sub: 6, elapsed: 7, timer: 8, kcal: 11, power: 20, profile: 110 } as const;
const SUB: Record<number, string> = { 3: "Trailrunning", 6: "Radfahren drinnen", 14: "Rudergerät", 15: "Crosstrainer", 16: "Treppensteigen", 20: "Krafttraining", 26: "Cardio", 43: "Yoga", 44: "Pilates", 68: "Klettern drinnen", 69: "Bouldern", 70: "HIIT" };
const SPORT: Record<number, string> = {
  1: "Laufen", 2: "Radfahren", 4: "Fitness", 5: "Schwimmen", 6: "Basketball", 7: "Fußball", 8: "Tennis", 11: "Gehen", 12: "Langlauf", 13: "Skifahren", 14: "Snowboarden",
  15: "Rudern", 16: "Bergsteigen", 17: "Wandern", 19: "Paddeln", 21: "E-Bike", 30: "Inlineskaten", 31: "Klettern", 33: "Eislaufen", 35: "Schneeschuhwandern", 37: "Stand-up-Paddeln", 38: "Surfen",
  41: "Kajak", 47: "Boxen", 48: "Klettern", 62: "HIIT", 64: "Racketsport", 75: "Volleyball", 83: "Tanzen", 84: "Seilspringen", 86: "Mobility",
};

type Def = { global: number; little: boolean; size: number; fields: { num: number; size: number; at: number }[] };

export function parseFit(buf: ArrayBuffer): Training[] {
  const v = new DataView(buf), out: Training[] = [];
  let file = 0, recorded = false;
  // Mehrere FIT-Dateien dürfen aneinandergehängt sein.
  while (file + 12 <= v.byteLength && v.getUint32(file + 8) === 0x2e464954) {
    let p = file + v.getUint8(file);
    const end = p + v.getUint32(file + 4, true);
    if (end > v.byteLength) throw new Error("FIT-Datei unvollständig");
    const defs = new Map<number, Def>();
    while (p < end) {
      const h = v.getUint8(p++);
      if (!(h & 0x80) && h & 0x40) {
        const little = v.getUint8(p + 1) === 0, count = v.getUint8(p + 4), def: Def = { global: v.getUint16(p + 2, little), little, size: 0, fields: [] };
        p += 5;
        for (let i = 0; i < count; i++, p += 3) {
          def.fields.push({ num: v.getUint8(p), size: v.getUint8(p + 1), at: def.size });
          def.size += v.getUint8(p + 1);
        }
        if (h & 0x20) for (let n = v.getUint8(p++); n > 0; n--, p += 3) def.size += v.getUint8(p + 1);
        defs.set(h & 0x0f, def);
        continue;
      }
      const def = defs.get(h & 0x80 ? (h >> 5) & 3 : h & 0x0f);
      if (!def || p + def.size > end) throw new Error("FIT-Datei beschädigt");
      // Der größte Wert eines Typs bedeutet "keine Angabe".
      const get = (num: number) => {
        const f = def.fields.find((x) => x.num === num);
        if (!f || ![1, 2, 4].includes(f.size)) return undefined;
        const n = f.size === 1 ? v.getUint8(p + f.at) : f.size === 2 ? v.getUint16(p + f.at, def.little) : v.getUint32(p + f.at, def.little);
        return n === 2 ** (8 * f.size) - 1 ? undefined : n;
      };
      if (def.global === RECORD && !recorded) recorded = !!get(RECORD_POWER);
      if (def.global === SESSION) {
        const start = get(F.start), ms = get(F.timer) ?? get(F.elapsed) ?? 0, sport = get(F.sport) ?? -1;
        const label = def.fields.find((x) => x.num === F.profile);
        const profile = label && new TextDecoder().decode(new Uint8Array(buf, p + label.at, label.size)).split("\0")[0].trim();
        // Freistil speichern Uhren ohne bestimmte Sportart: 0 allgemein, 10 Training, 254 alle.
        const sub = get(F.sub) ?? 0, free = [0, 10, 254].includes(sport) && (sub === 0 || sub === 254);
        const strength = free || sub === 20 || /freistil|freestyle|krafttraining|strength/i.test(sport === 5 ? "" : (profile ?? ""));
        const cut = strength ? CUT.freeOrStrength : sport === 2 && !get(F.power) ? CUT.cycling : sport === 11 ? CUT.walking : 0;
        // 3 ist der Wechsel zwischen zwei Sportarten
        if (start !== undefined && sport !== 3) {
          const at = (start + FIT_EPOCH) * 1000;
          out.push({ start: at, date: format(at, "yyyy-MM-dd"), name: SUB[sub] ?? SPORT[sport] ?? (profile || (free ? "Freistil" : "Training")), minutes: Math.round(ms / 60_000), kcal: get(F.kcal) || undefined, cut });
        }
      }
      p += def.size;
    }
    file = end + 2;
  }
  if (!file) throw new Error("Keine FIT-Datei");
  // Manche Geräte schreiben die Watt nur in den Verlauf, nicht in die Zusammenfassung.
  if (recorded && out.length === 1 && out[0].cut === CUT.cycling) out[0].cut = 0;
  return out;
}

const unpack = (data: BlobPart, how: "deflate-raw" | "gzip") =>
  new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream(how as CompressionFormat))).arrayBuffer();

async function unzip(buf: ArrayBuffer): Promise<ArrayBuffer[]> {
  const v = new DataView(buf), out: ArrayBuffer[] = [];
  let e = v.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return out;
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n > 0; n--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), len = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, len));
    if (/\.fit$/i.test(name)) {
      const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = buf.slice(from, from + size);
      out.push(method === 0 ? data : await unpack(data, "deflate-raw"));
    }
    p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

export async function readTrainings(file: Blob): Promise<Training[]> {
  const buf = await file.arrayBuffer(), magic = buf.byteLength > 3 ? new DataView(buf).getUint16(0) : 0;
  const parts = magic === 0x504b ? await unzip(buf) : [magic === 0x1f8b ? await unpack(buf, "gzip") : buf];
  return parts.flatMap(parseFit);
}

/** Datei aus Base64-Text, wie ihn ein iPhone-Kurzbefehl in die Zwischenablage legt. */
export function fileFromText(text: string): File | undefined {
  const b64 = text.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (b64.length < 20 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return undefined;
  try {
    return new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], "der Zwischenablage");
  } catch {
    return undefined;
  }
}

/** Erst der Abzug vom Gesamtwert, dann der Ruheverbrauch (1 kcal je kg und Stunde), denn der steckt schon im Pausetag. */
export const activeKcal = (t: Pick<Training, "kcal" | "cut" | "minutes">, kg: number) =>
  t.kcal === undefined ? undefined : Math.max(0, Math.round(t.kcal * (1 - t.cut / 100) - (kg * t.minutes) / 60));
