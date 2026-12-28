import { addDays, type ISODate } from "./dates";
import type { Entry, Item } from "./db";
import { nutrientsOf, sum } from "./nutrition";

export const HABITS = ["sugar", "alcohol", "salt", "satFat"] as const;
export type Habit = (typeof HABITS)[number];
export const HABIT_LABEL: Record<Habit, string> = { sugar: "Viel Zucker", alcohol: "Alkohol", salt: "Viel Salz", satFat: "Viel gesättigtes Fett" };

/** Verglichen wird mit dem Median der vollständigen Tage aus den 28 Tagen davor. */
export const WINDOW = 28, MIN_DAYS = 7;
const FACTOR = 1.5;
/** So viel Gramm müssen es mindestens mehr sein, sonst fiele bei kleinen Mengen schon wenig auf. */
const EXTRA = { sugar: 20, salt: 2, satFat: 8 } as const;

const FREE = /alkoholfrei|ohne alkohol|alcohol[- ]?free|non[- ]?alcoholic|(^|[^\d.,])0([.,]0+)? ?%/i;
const DRINK = new Set(("beer lager pils pilsner pilsener ipa ale stout kölsch hefeweizen helles radler wine vino sekt champagner champagne prosecco cava crémant secco aperol hugo "
  + "wodka vodka gin rum whisky whiskey bourbon cognac brandy tequila mezcal grappa ouzo raki absinth liqueur jägermeister ramazzotti baileys mojito caipirinha caipi margarita "
  + "daiquiri negroni sangria cider cidre sherry martini wermut campari alkopop").split(" "));
/** Auch als Ende eines Worts, etwa Weißbier, Rotwein oder Eierlikör. */
const ENDING = /(bier|wein|weinschorle|sekt|schnaps|likör|bowle|obstbrand|weinbrand)$/;
const NOT_DRINK = /schwein$|^(malzbier|ingwerbier|wurzelbier|butterbier|ginger|pizza|brot|brötchen|toast|mehl|sauce|soße|sosse|essig|gulasch|braten|suppe|risotto|marinade|senf|schokolade|pralinen?|kuchen|torte|eis|chips|wurst|käse|teig|dressing|salami|schinken)$/;

export function isAlcohol({ name, foodId, alcohol }: Pick<Item, "name" | "foodId" | "alcohol">) {
  if (FREE.test(name)) return false;
  // Gruppe P im Bundeslebensmittelschlüssel sind die alkoholischen Getränke.
  if (foodId?.startsWith("bls:")) return foodId[4] === "P";
  if (alcohol !== undefined) return alcohol >= 1.2;
  const words = name.toLowerCase().split(/[^\p{L}]+/u);
  return !words.some((w) => NOT_DRINK.test(w)) && words.some((w) => DRINK.has(w) || ENDING.test(w));
}

const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export type Hit = { habit: Habit; value?: number; usual?: number; names?: string[] };

/** Auffälliges je Tag. Unvollständige Tage können auffallen, zählen aber nicht zum Üblichen. */
export function findHabits(entries: Entry[], incomplete: Set<ISODate>, from: ISODate) {
  const byDay = new Map<ISODate, Entry[]>();
  for (const e of entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const totals = new Map([...byDay].map(([date, list]) => [date, sum(list.map(nutrientsOf)).total]));
  const hits = new Map<ISODate, Hit[]>();
  for (const [date, list] of byDay) {
    if (date < from) continue;
    const found: Hit[] = [];
    for (const habit of HABITS) {
      if (habit === "alcohol") {
        const names = [...new Set(list.filter(isAlcohol).map((e) => e.name))];
        if (names.length) found.push({ habit, names });
        continue;
      }
      const value = totals.get(date)![habit];
      if (value === undefined) continue;
      const before = Array.from({ length: WINDOW }, (_, i) => addDays(date, -i - 1))
        .flatMap((d) => (incomplete.has(d) ? [] : (totals.get(d)?.[habit] ?? [])));
      if (before.length < MIN_DAYS) continue;
      const usual = median(before);
      if (value >= usual * FACTOR && value >= usual + EXTRA[habit]) found.push({ habit, value, usual });
    }
    if (found.length) hits.set(date, found);
  }
  return hits;
}
