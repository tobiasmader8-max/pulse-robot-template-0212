import { db, saveFood, type Food, type SourceId } from "../db";
import { SourceError } from "./http";
import { offByBarcode } from "./off";
import { usdaByBarcode } from "./usda";

const MAX_AGE = 30 * 86_400_000;

export type Lookup =
  | { status: "found"; food: Food }
  /** failed: Quellen, die nicht geantwortet haben. Dann ist "nicht gefunden" keine sichere Aussage. */
  | { status: "missing"; failed: { source: SourceId; error: unknown }[] };

/** Reihenfolge: eigene Produkte, frischer Zwischenspeicher, Open Food Facts, USDA, alter Zwischenspeicher. */
export async function lookupBarcode(code: string, usdaKey?: string): Promise<Lookup> {
  const local = await db.foods.where("barcode").equals(code).toArray();
  const own = local.find((f) => f.source === "own");
  if (own) return { status: "found", food: own };
  const cached = local.sort((a, b) => b.updatedAt - a.updatedAt)[0];
  if (cached && Date.now() - cached.updatedAt < MAX_AGE) return { status: "found", food: cached };

  const failed: { source: SourceId; error: unknown }[] = [];
  let partial: Food | undefined;
  const sources: [SourceId, () => Promise<Food | undefined>][] = [
    ["off", () => offByBarcode(code)],
    ["usda", () => usdaByBarcode(code, usdaKey)],
  ];
  for (const [source, get] of sources) {
    try {
      const food = await get();
      if (food?.per100.kcal !== undefined) return { status: "found", food: await saveFood(food) };
      partial ??= food;
    } catch (error) {
      failed.push({ source, error: error instanceof SourceError ? error : new SourceError("server") });
    }
  }
  if (cached) return { status: "found", food: cached };
  if (partial) return { status: "found", food: await saveFood(partial) };
  return { status: "missing", failed };
}

export const normalizeText = (s: string) =>
  s.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Einfache Wörter, die in den Datenbanken anders heißen. Diese Lebensmittel stehen dann ganz oben. */
const STAPLES: Record<string, RegExp> = {
  milch: /^(h-)?(voll|fettarme )milch\b(?! ?(pulver|schoko))|^milch\b.*(fett|pasteurisiert)/,
  ei: /^huhnerei (roh|gekocht|gebacken|pochiert)$/,
  eier: /^huhnerei (roh|gekocht|gebacken|pochiert)$/,
  quark: /^speisequark /,
  magerquark: /^speisequark magerstufe/,
  butter: /^(suss|sauer)rahmbutter$|^butter (gesalzen|mild gesauert)$/,
  brot: /^(vollkorn|roggen|dinkel|roggenmisch|weizenmisch|weiss|roggenvollkorn)brot$/,
  nudeln: /^(eierteigwaren|teigwaren eifrei|vollkorneierteigwaren),? (roh|gekocht)$/,
  pasta: /^(eierteigwaren|teigwaren eifrei|vollkorneierteigwaren),? (roh|gekocht)$/,
  zucker: /^zucker (weiss|braun)/,
  ol: /^(oliven|raps|sonnenblumen)ol\b/,
  salz: /^speisesalz\/|^speisesalz jodiert\/jodsalz$/,
  mehl: /^(weizen|roggen|dinkel) mehl, type (405|550|630|1050|997)$/,
  haferflocken: /^hafer flocken$/,
  hafer: /^hafer flocken$/,
  reis: /^reis (gekocht|poliert, roh|unpoliert, roh)$/,
  kartoffeln: /^kartoffel (un)?geschalt, (roh|gekocht)$/,
  kase: /^(gouda|emmentaler|mozzarella|parmesan|feta)\b(?! paniert).{0,24}$/,
  mandeln: /^mandel suss$/,
  tomaten: /^tomate (roh|gekocht)$/,
  bananen: /^banane roh$/,
  zwiebeln: /^(speise)?zwiebel (roh|gedunstet)$/,
  karotten: /^karotte\/mohre, (roh|gekocht)$/,
  mohren: /^karotte\/mohre, (roh|gekocht)$/,
  rinderhack: /^rind hackfleisch, (roh|gekocht|gegrillt)$/,
  linsen: /^linsen? [^,]*(roh|reif|gekocht)/,
  hahnchen: /^hahnchen brustfilet, (roh|gekocht|gegrillt)$/,
};

/** Rang eines Namens für ein Suchwort, klein ist besser: ganzes Wort vorn, Zusammensetzung wie „Vollmilch“, ganzes Wort weiter hinten, nur der Wortanfang, irgendwo. */
function rank(name: string, word: string) {
  if (name === word) return -1;
  if (STAPLES[word]?.test(name)) return 0;
  // „mit Milch“ oder „(mit Butter)“ nennt nur eine Zutat.
  const head = name.split(/ mit | in | ohne |\(/)[0];
  const words = head.split(/[^a-z0-9-]+/).filter(Boolean), at = words.indexOf(word);
  if (at === 0) return 1;
  if (words[0]?.endsWith(word) && !words[0].includes("-")) return 2;
  if (at > 0) return 3;
  if (name.startsWith(word) || name.replace(/[^a-z0-9]/g, "").startsWith(word)) return 4;
  return name.includes(` ${word}`) ? 5 : 6;
}

/** Alle Wörter müssen vorkommen, auch zusammengeschrieben („Haferflocken“ findet „Hafer Flocken“). Bei gleichem Rang kurze Namen zuerst. */
export function rankFoods<T extends { name: string; brand?: string }>(foods: T[], q: string, limit = 20): T[] {
  const words = normalizeText(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: [number, T][] = [];
  for (const f of foods) {
    const name = normalizeText(f.name), hay = normalizeText(`${f.name} ${f.brand ?? ""}`);
    const joined = hay.replace(/[^a-z0-9]/g, "");
    const staple = words.length === 1 && STAPLES[words[0]]?.test(name);
    if (!staple && !words.every((w) => hay.includes(w) || (w.length >= 6 && joined.includes(w)))) continue;
    scored.push([rank(name, words[0]) * 1000 + f.name.length, f]);
  }
  return scored.sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, f]) => f);
}

export async function refreshOff(code: string) {
  const food = await offByBarcode(code);
  if (food?.per100.kcal !== undefined) await saveFood(food);
}
