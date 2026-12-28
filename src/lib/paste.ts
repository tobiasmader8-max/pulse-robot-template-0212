import type { Item, Unit } from "./db";
import type { Nutrients } from "./nutrition";

/** Liest Lebensmittel und Nährwerte aus einem eingefügten Text, etwa der Antwort eines Chats. */

type Key = "kcal" | "protein" | "carbs" | "fat" | "sugar" | "satFat" | "fiber" | "salt";
type Amount = { amount: number; unit: Extract<Unit, "g" | "ml"> };
type Draft = { name: string; size?: Amount; per100: boolean; n: Partial<Record<Key, number>> };

const NUM = String.raw`\d+(?:[.,]\d+)*`;
const RANGE = String.raw`(${NUM})(?:\s*(?:-|bis|to)\s*(${NUM}))?`;
const PER100 = /(?:pro|je|per|auf)\s*100\s*(?:g|ml|gramm)\b|\/\s*100\s*(?:g|ml)\b|^\s*\(?100\s*(?:g|ml)\)?\s*$/i;
const TOTAL = /^(?:gesamt|insgesamt|summe|total|zusammen|in summe)/i;
/** Angaben zum Tagesbedarf sind kein Essen. */
const DAILY = /tagesbedarf|tagesziel|pro tag|am tag|täglich|empfohlen|empfehlung|daily/i;
const PORTION = /(?:pro|je|per) (?:portion|stück|serving)/i;
/** Werte, die das Tagebuch hier nicht übernimmt. */
const OTHER = /vitamin|ungesättigt|unsaturated|natrium|sodium|kalium|potassium|calcium|kalzium|eisen|iron|magnesium|zink|cholester|omega|koffein|alkohol|glyk/i;
const CHATTER = /^(?:klar|gern|hier|natürlich|sicher|okay|ok|super|hinweis|tipp|note)(?![\p{L}])/iu;
const GENERIC = /^(?:die |deine |hier (?:sind|ist) )*(?:ungefähren?|geschätzten?|durchschnittlichen?|typischen?)?\s*(?:nährwert\w*|nährstoffe?|makro\w*|kalorien|werte?|menge|angaben?|portion|(?:pro|je|per) (?:portion|stück|serving)|lebensmittel|zutat(?:en)?|komponente|nutrition(?: facts)?|nutrient|macros|food)(?:\s*\(?(?:pro|je|per)\b.*)?$/i;

function toNum(s: string, kcal: boolean) {
  // 1.250 kcal ist ein Tausenderpunkt, bei Gramm ist jedes Trennzeichen ein Komma.
  if (kcal && /^\d{1,3}(?:[.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));
  return Number(s.replace(",", "."));
}
const mid = (a: string, b: string | undefined, kcal: boolean) => {
  const x = toNum(a, kcal), y = b === undefined ? x : toNum(b, kcal);
  return (x + y) / 2;
};

function keyOf(s: string): Key | undefined {
  if (/ungesättigt|unsaturated|natrium|sodium/i.test(s)) return undefined;
  if (/gesättigt|saturated/i.test(s)) return "satFat";
  if (/zucker|sugar/i.test(s)) return "sugar";
  if (/ballaststoff|fib(?:er|re)/i.test(s)) return "fiber";
  if (/salz|salt/i.test(s)) return "salt";
  if (/kcal|kalorie|energie|brennwert|calorie|energy/i.test(s)) return "kcal";
  if (/eiwei(?:ß|ss)|protein/i.test(s)) return "protein";
  if (/kohlenhydrat|carb|^kh$/i.test(s)) return "carbs";
  if (/fett|fat/i.test(s)) return "fat";
  // Kurzform wie „KH 45 g, E 30 g, F 12 g“
  return ({ E: "protein", P: "protein", K: "carbs", C: "carbs", F: "fat" } as const)[s];
}

const tidy = (s: string) => s
  .replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[*_`]+/g, "").replace(/[–—−]/g, "-").replace(/\\([~|])/g, "$1")
  .replace(/[~≈<>]\s*(?=\d)/g, "").replace(/\b(?:ca\.|circa|etwa|ungefähr|rund|approx\.?|about)\s*(?=\d)/gi, "").replace(/\bca\s+(?=\d)/gi, "")
  .replace(/\bGramm\b/gi, "g").replace(/\bMilliliter\b/gi, "ml");

const SIZE = new RegExp(String.raw`${RANGE}\s*(kg|g|ml|l)(?![\wäöüß])`, "i");
function sizeOf(s: string): Amount | undefined {
  const m = SIZE.exec(s.replace(new RegExp(PER100.source, "gi"), " "));
  if (!m) return undefined;
  const u = m[3].toLowerCase(), amount = mid(m[1], m[2], false) * (u === "kg" || u === "l" ? 1000 : 1);
  return amount > 0 && amount <= 5000 ? { amount: Math.round(amount), unit: u === "ml" || u === "l" ? "ml" : "g" } : undefined;
}

function nameOf(s: string) {
  let t = s.replace(new RegExp(PER100.source, "gi"), " ").replace(new RegExp(SIZE.source, "gi"), " ").replace(/\(\s*(?:ca\.?|je|pro|à)?\s*[,;]?\s*\)/gi, " ")
    .replace(/^[\s#>•·\-+]+/, "").replace(/^\d+[.)]\s+/, "").replace(/[^\p{L}\p{N}\s.,()&%/'-]/gu, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/^(?:die |deine |hier (?:sind|ist) (?:die )?)?(?:(?:ungefähren?|geschätzten?|durchschnittlichen?) )?(?:nährwerte?|kalorien|makros) (?:für|von|in|eines|einer) /i, "");
  for (let old = ""; old !== t; ) {
    old = t;
    t = t.replace(/[\s:,;(/-]+$/, "").replace(/\s(?:hat|haben|enthält|enthalten|liefert|liefern|sind|ist|kommt auf|kommen auf|mit|von|und|etwa|ungefähr|rund|ca\.?|circa|insgesamt|dabei|has|contains)$/i, "");
  }
  t = t.replace(/^(?:ein|eine|einen|einer|der|die|das|a|an|the)\s+(?=\p{L})/iu, "").trim();
  if ((t.match(/\(/g)?.length ?? 0) > (t.match(/\)/g)?.length ?? 0)) t += ")";
  return /\p{L}{2}/u.test(t) && !GENERIC.test(t) && !CHATTER.test(t) ? (t[0].toUpperCase() + t.slice(1)).slice(0, 80) : "";
}

const LABEL = String.raw`(?:(?:mehrfach |einfach )?(?:un)?gesättigte?n?(?: fett\p{L}*| fat)?|(?:un)?saturated(?: fat)?|natrium|sodium|zucker|sugars?|ballaststoffe?|fib(?:er|re)|salz|salt|kalorien|energie|brennwert|calories|energy|eiwei(?:ß|ss)|proteine?|kohlenhydrate?n?|(?:net )?carb(?:s|ohydrates?)|kh|fett|fat|[epkcf](?=:?\s*\d))(?![\p{L}-])`;
const TOKEN = new RegExp(String.raw`(?<label>${LABEL})|(?<a>${NUM})(?:\s*(?:-|bis|to)\s*(?<b>${NUM}))?\s*(?<unit>kcal|kj|mg|kg|g|ml|l|%|kalorien|calories|cal|stück|scheiben?|el|tl)?(?![\p{L}\d])`, "giu");

/** Zwischen Bezeichnung und Zahl dürfen nur Füllwörter stehen, sonst gehört beides nicht zusammen. */
const near = (gap: string) => !/\p{L}/u.test(gap.replace(/gesamt|insgesamt|gehalt|ist|sind|liegt|bei|an|davon|reines|of/gi, ""));

/** Nährwerte einer Zeile und der Text davor. */
function readLine(raw: string): { n: Draft["n"]; before: string } {
  const line = raw.replace(new RegExp(PER100.source, "gi"), (x) => " ".repeat(x.length));
  const n: Draft["n"] = {};
  let start = line.length;
  const put = (k: Key, v: number, at: number) => {
    if (n[k] === undefined && Number.isFinite(v)) n[k] = v;
    start = Math.min(start, at);
  };
  // Teilstücke enthalten meist genau einen Wert; ein Komma zwischen Ziffern trennt nicht.
  for (const part of line.matchAll(/(?:[^,;·•|()/]|,(?=\d))+/g)) {
    if (OTHER.test(part[0])) continue;
    let label: { key?: Key; at: number; end: number } | undefined, num: { v: number; at: number; end: number } | undefined;
    for (const m of part[0].matchAll(TOKEN)) {
      const at = part.index! + m.index!, end = at + m[0].length, g = m.groups!, unit = g.unit?.toLowerCase();
      if (g.label && /\p{L}$/u.test(line.slice(0, at)) && !/gesamt$/i.test(line.slice(0, at))) continue;
      if (label && !near(line.slice(label.end, at))) label = undefined;
      if (num && !near(line.slice(num.end, at))) num = undefined;
      if (g.label) {
        const key = keyOf(g.label);
        if (num) { if (key) put(key, num.v, num.at); num = undefined; }
        else label = key && { key, at, end };
        continue;
      }
      if (unit && !/^(?:kcal|kalorien|calories|cal|g|mg)$/.test(unit)) continue;
      if (unit === "kcal" || unit === "kalorien" || unit === "calories" || unit === "cal") {
        put("kcal", mid(g.a, g.b, true), label?.key === "kcal" ? label.at : at);
        label = undefined;
        continue;
      }
      const v = mid(g.a, g.b, label?.key === "kcal") / (unit === "mg" ? 1000 : 1);
      if (label) { if (label.key) put(label.key, v, label.at); label = undefined; }
      else if (unit === "g" || unit === "mg") num = { v, at, end };
    }
  }
  return { n, before: raw.slice(0, start) };
}

const cells = (l: string) => (l.includes("|") ? l.trim().replace(/^\||\|$/g, "").split("|") : l.split("\t")).map((c) => c.trim());
const isRow = (l: string) => /\|.*\||[^|]\|[^|]|\t/.test(l);
function cellValue(s: string, k: Key) {
  const kcal = k === "kcal" ? new RegExp(String.raw`${RANGE}\s*kcal`, "i").exec(s) : null;
  const m = kcal ?? new RegExp(RANGE).exec(s);
  if (!m || (k === "kcal" && !kcal && /kj/i.test(s))) return undefined;
  return mid(m[1], m[2], k === "kcal") / (k !== "kcal" && /\d\s*mg\b/i.test(s) ? 1000 : 1);
}

function readTable(rows: string[][], title: string, per100: boolean): Draft[] {
  const [head, ...body] = rows;
  const keys = head.map((h, i) => (i ? keyOf(h) : undefined));
  if (keys.some(Boolean)) {
    // Eine Zeile je Lebensmittel
    const sizeCol = head.findIndex((h, i) => i > 0 && !keys[i] && /menge|portion|gewicht|gramm|amount|größe|serving|weight/i.test(h));
    const all = per100 || head.some((h) => PER100.test(h));
    return body.map((r) => {
      const n: Draft["n"] = {};
      keys.forEach((k, i) => { const v = k && r[i] ? cellValue(r[i], k) : undefined; if (k && v !== undefined && n[k] === undefined) n[k] = v; });
      const cell = sizeCol > 0 ? (r[sizeCol] ?? "") : "";
      const size = sizeOf(cell) ?? (/^\d+$/.test(cell) && /gramm|\(g\)|in g\b/i.test(head[sizeCol]) ? { amount: Number(cell), unit: "g" as const } : undefined) ?? sizeOf(r[0]);
      return { name: TOTAL.test(r[0]) ? r[0] : nameOf(r[0]), size, per100: all || PER100.test(r[0]), n };
    });
  }
  // Eine Zeile je Nährwert. Die Spalten sind Bezugsmengen oder verschiedene Lebensmittel.
  const hasHead = !keyOf(head[0]) || !/\d/.test(head.slice(1).join(""));
  const lines = hasHead ? body : rows;
  const cols = (hasHead ? head : head.map(() => "")).slice(1).map((h, i) => {
    const n: Draft["n"] = {};
    for (const r of lines) { const k = keyOf(r[0]), v = k && r[i + 1] ? cellValue(r[i + 1], k) : undefined; if (k && v !== undefined && n[k] === undefined) n[k] = v; }
    const basis = PER100.test(h), name = basis || /portion|menge|wert|gesamt|stück|amount|serving/i.test(h) ? "" : nameOf(h);
    return { name, size: sizeOf(h), per100: basis || (per100 && !/portion|gesamt/i.test(h)), n };
  }).filter((c) => Object.keys(c.n).length);
  if (cols.length > 1 && cols.every((c) => c.name)) return cols;
  const best = cols.find((c) => !c.per100) ?? cols[0];
  return best ? [{ ...best, name: nameOf(title) || best.name, size: best.size ?? sizeOf(title) }] : [];
}

const useful = (d: Draft) => d.n.kcal !== undefined || (["protein", "carbs", "fat"] as const).filter((k) => d.n[k] !== undefined).length > 1;

export function parseText(text: string): Item[] {
  const lines = text.slice(0, 20000).split(/\r?\n/).map(tidy);
  const out: Draft[] = [];
  let title = "", per100 = false, open: Draft | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (isRow(line) && isRow(lines[i + 1] ?? "")) {
      const rows: string[][] = [];
      for (; i < lines.length && isRow(lines[i]); i++) if (!/^[\s|:\-\t]+$/.test(lines[i])) rows.push(cells(lines[i]));
      i--;
      if (rows.length) out.push(...readTable(rows, title, per100));
      open = undefined;
      continue;
    }
    const { n, before } = readLine(line);
    if (!Object.keys(n).length) {
      // Überschrift oder Einleitung: Name und Bezugsmenge für die folgenden Werte
      if (DAILY.test(line) || (open && OTHER.test(line))) continue;
      const basis = PER100.test(line) ? true : PORTION.test(line) ? false : undefined;
      const name = line.length <= 100 && !/[.!?]\s*$/.test(line) ? nameOf(line) : "", size = sizeOf(line);
      if (basis !== undefined) { per100 = basis; open = undefined; }
      if (name) {
        title = line;
        open = undefined;
        if (size) per100 = false;
      } else if (size && open && !open.size) open.size = size;
      else if (size) title = `${title} ${size.amount} ${size.unit}`;
      continue;
    }
    if (DAILY.test(line)) continue;
    const own = PER100.test(line), total = TOTAL.test(before.replace(/^[\s#>•·\-+]+/, "")), name = total ? "Gesamt" : nameOf(before);
    if (name && (n.kcal !== undefined || Object.keys(n).length > 1)) {
      const d = { name, size: sizeOf(before), per100: own || (per100 && !total), n };
      out.push(d);
      open = d;
    } else if (!name) {
      if (!open) {
        const label = nameOf(title), prev = out.find((d) => d.name === label && d.per100);
        open = { name: label, size: sizeOf(before) ?? sizeOf(title), per100: own || per100, n: {} };
        // Erst pro 100 g, dann pro Portion: die Portion gilt.
        if (prev && !open.per100) out.splice(out.indexOf(prev), 1);
        out.push(open);
      }
      for (const [k, v] of Object.entries(n)) open.n[k as Key] ??= v;
    }
  }
  const good = out.filter(useful), parts = good.filter((d) => !TOTAL.test(d.name));
  const used = parts.length ? parts : good.map((d) => ({ ...d, name: nameOf(title) || "" }));
  return used.slice(0, 30).flatMap((d) => {
    const top = d.per100 ? 100 : 5000;
    const base: Nutrients = Object.fromEntries(Object.entries(d.n).filter(([k, v]) => v <= (k === "kcal" ? (d.per100 ? 900 : 20000) : top)));
    if (!Object.keys(base).length) return [];
    const name = d.name || "Eingefügt";
    if (d.per100) return [{ name, unit: d.size?.unit ?? "g", amount: d.size?.amount ?? 100, baseAmount: 100, base }];
    return [d.size ? { name, ...d.size, baseAmount: d.size.amount, base } : { name, unit: "portion" as const, amount: 1, baseAmount: 1, base }];
  });
}
