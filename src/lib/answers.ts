import { format } from "date-fns";
import type { ISODate } from "./dates";
import { MEALS, type Entry, type Item, type Meal, type Recipe } from "./db";
import { findHabits, isAlcohol, MIN_DAYS } from "./habits";
import { nutrientsOf, sum, type Targets } from "./nutrition";

/** Antworten für das Tagebuch von Pulswerk. Die Kennungen sind dieselben wie dort in src/lib/behaviors.ts. */
export type Answers = { yes: string[]; no: string[]; /** Gegessen und Tagesziel, nur bei vollständigen Tagen. */ kcal?: number; goal?: number };

/** `find` trifft, wenn der Name dazugehört. Was `not` trifft, wird vorher aus dem Namen gestrichen. */
type Rule = { find: RegExp; not?: RegExp; /** Trifft das, gehört der ganze Name nicht dazu. */ never?: RegExp; /** Gruppen im Bundeslebensmittelschlüssel, die immer dazugehören. */ bls?: string };
/** Ersatzprodukte: Der Name nennt Fleisch oder Milch, drin ist keins von beiden. */
const PLANT = /vegan|pflanzlich|plant[- ]?based|\btofu|seitan|tempeh|\bsoja|sojaschnetzel|alternative|ersatz\b|beyond|planted|veggie|vegetarisch/;
const VEGAN = /vegan|pflanzlich|plant[- ]?based|basis pflanzenfett/;
const RULES = {
  fleisch: {
    bls: "UVW",
    find: /fleisch|hähnchen|hühnchen|huhn|hühner|pute|truthahn|geflügel|\brind|\bkalb|schwein|speck|schinken|salami|wurst|würst|wiener\b|frankfurter\b|bacon|steak|\bhack|bifteki|döner|kebap|kebab|gyros|souvlaki|schnitzel|leberkäs|gulasch|burger|chicken|\bbeef|\bpork|\bturkey|\blamm|\bente\b|\bbolognese|\bragout?\b|carbonara|chorizo|mortadella|frikadelle|bulette|pflanzerl|cevapcici|ćevap|pastrami|prosciutto|leberknödel|maultasche|saltimbocca|cordon bleu|nuggets|jerky|landjäger|kabanos|currywurst|ribs\b/,
    not: /fruchtfleisch|fleischtomaten?|kokosfleisch|hühnerei(er)?|hühner-ei|(fisch|gemüse|kartoffel|tofu|käse|spinat|linsen|bohnen|halloumi|lachs|veggie|sellerie|bohnen)[- ]?(burger|frikadellen?|schnitzel|gulasch|nuggets|bolognese|pflanzerl|bulette)|frankfurter (pudding|kranz)|(lim|straß|salz|frei|regens|magde|augs)burger|burgers? ?(bun|brötchen|sauce|soße)s?|wiener (melange|kaffee)|steak(gewürz| ?pommes)|(hähnchen|gyros|döner)gewürz|hacker\S*/,
  },
  fisch: { bls: "T", find: /fisch|lachs|forelle|hering|makrele|sardine|sardelle|anchovi|kabeljau|dorsch|seelachs|zander|garnele|shrimp|scampi|krabbe|muschel|sushi|matjes|calamari|\baal\b|\btuna\b|\bsalmon\b|surimi/ },
  milch: {
    find: /milch|joghurt|jogurt|yoghurt|yogurt|quark|topfen|skyr|kefir|käse|cheese|mozzarella|parmesan|\bfeta|gouda|emmentaler|cheddar|camembert|\bbrie\b|ricotta|mascarpone|halloumi|burrata|tilsiter|edamer|gorgonzola|butter|sahne|\brahm|obers\b|schmand|crème|creme fraiche|molke|whey|casein|kasein|ayran|lassi|cappuccino|latte|macchiato|kakao mit|pudding|speiseeis|eiscreme|\bpizza|lasagne|tiramisu|protein[- ]?shake|eiweiß[- ]?shake/,
    not: /(kokos|kokosnuss|mandel|hafer|soja|reis|cashew|erbsen|haselnuss|dinkel|nuss)[- ]?(milch|joghurt|jogurt|quark|sahne|drink|butter)|(leber|fleisch)käse?|(erdnuss|mandel|nuss|cashew|kakao|shea|pflanzen|sonnenblumen)[- ]?butter|peanut butter|butter(nut\S*|bohnen?|birnen?|pilze?|säure|bier)|milchsäure\S*|milchner|(hafer|soja|mandel)[- ]?(latte|cappuccino)|ohne (milch|butter|sahne|käse)|obstkäse|quarkfrei/,
    bls: "M",
  },
  ei: { find: /\bei\b|\beier|hühnerei|rührei|spiegelei|omelett?e?|mayonnaise|\bmayo\b|eierteig|kaiserschmarr|pfannkuchen|palatschinken|honig|gelatine|gummibär|biskuit/, not: /eifrei|ohne ei\b|honigmelone/ },
  gluten: {
    find: /brot|brötchen|semmel|toast|baguette|ciabatta|croissant|\bbrez|breze|laugen|nudel|pasta|spaghetti|penne|fusilli|tagliatelle|linguine|farfalle|rigatoni|makkaroni|teigwaren|ravioli|tortellini|tortelloni|gnocchi|lasagne|spätzle|pizza|kuchen|torte|keks|plätzchen|\bcookie|waffel|muffin|donut|krapfen|gebäck|strudel|weizen|dinkel|roggen|gerste|grieß|bulgur|couscous|seitan|knödel|müsli|granola|\bwrap|burger|döner|sandwich|bagel|panini|paniert|\bbier|weißbier|kaiserschmarr|pfannkuchen|palatschinken|flammkuchen|maultasche/,
    never: /glutenfrei|gluten[- ]free/,
    not: /(lim|straß|salz|frei|regens|magde|augs)burger|buchweizen\S*|(reis|glas|konjak|shirataki|zucchini)[- ]?nudeln?|(reis|mais)waffeln?|brotaufstrich|brot(zeit|belag)|weizenkeimöl|kartoffelknödel/,
  },
  koffein: {
    find: /kaffee|coffee|espresso|cappuccino|macchiato|\blatte\b|cold brew|americano|flat white|ristretto|\bcola|\bcoke\b|pepsi|energy|red bull|monster\b|rockstar|\bmate\b|club[- ]mate|schwarztee|schwarzer tee|grüntee|grüner tee|earl grey|\bchai|matcha|eistee|koffein|caffeine|guarana|pre[- ]?workout|\bbooster/,
    never: /entkoffeiniert|koffeinfrei|ohne koffein|decaf|schokolade|praline|speiseeis|gebäck|joghurt/,
    not: /kaffeeersatz|getreidekaffee|malzkaffee|kaffee(sahne|weißer|kuchen)|energy ?(ball|riegel|bar|gel)s?\S*|energieriegel/,
  },
  energy: { find: /energy|red bull|monster\b|rockstar/, not: /energy ?(ball|riegel|bar|gel)s?\S*/ },
  fastfood: { find: /mc ?donald|burger king|\bkfc\b|subway|big mac|whopper|mcchicken|\bmc[a-z]{4,}|burger|döner|dürüm|pommes|currywurst|nuggets|hot ?dog|\bpizza|leberkässemmel/, not: /(lim|straß|salz|frei|regens|magde|augs)burger|hamburger (art|pannfisch|rauchfleisch|national)|burgers? ?(bun|brötchen|sauce|soße)s?|pizza(teig|gewürz|käse|sauce|soße|tomaten)/ },
  fermentiert: { find: /joghurt|jogurt|yoghurt|yogurt|skyr|kefir|sauerkraut|kimchi|\bmiso|tempeh|kombucha|buttermilch|ayran|natto/ },
  proteinshake: { find: /(protein|eiweiß)[- ]?(shake|pulver|drink|isolat)|whey|casein|clear protein/ },
} satisfies Record<string, Rule>;
type RuleId = keyof typeof RULES;
/** Nur ein Ja ist sicher: Wer es nicht einträgt, kann es trotzdem genommen haben. */
const EXTRAS: [string, RegExp][] = [["kreatin", /\b[ck]reatine?\b/], ["magnesium", /^magnesium\b/], ["vitamind", /^vitamin d/], ["vitaminc", /^vitamin c\b/], ["vitaminb", /^vitamin b ?12/], ["multi", /multivitamin(?!.*saft)/], ["omega", /^(omega|fischöl)/], ["zink", /^zink\b/], ["eisen", /^eisen(tablette|präparat|kapsel)?\b/], ["kollagen", /kollagen|collagen/], ["elektrolyte", /elektrolyt|electrolyte/], ["booster", /pre[- ]?workout|\bbooster/]];

const clean = (name: string) => name.toLowerCase().normalize("NFC");
const groupOf = (i: Item) => (i.foodId?.startsWith("bls:") ? i.foodId[4] : "");
export function matches(i: Item, id: RuleId) {
  const { find, not, never, bls }: Rule = RULES[id], name = clean(i.name), animal = id === "fleisch" || id === "fisch";
  if (animal ? PLANT.test(name) : (id === "milch" || id === "ei") && VEGAN.test(name)) return false;
  if (never?.test(name)) return false;
  return (!!bls && bls.includes(groupOf(i) || "-")) || find.test(not ? name.replace(new RegExp(not.source, "g"), " ") : name);
}

/** Obst und Gemüse in Gramm. Null, wenn etwas davon ohne Gewicht eingetragen ist. */
const GREENS = /apfel|äpfel|birne|banane|beere|orange|mandarine|clementine|kiwi|mango|ananas|melone|traube|pfirsich|nektarine|pflaume|zwetschge|kirsche|aprikose|marille|granatapfel|grapefruit|obst|tomate|gurke|paprika|karotte|möhre|zucchini|aubergine|brokkoli|broccoli|blumenkohl|spinat|salat\b|kohl|lauch|zwiebel|spargel|kürbis|sellerie|fenchel|rote bete|radieschen|rucola|mangold|gemüse|champignon|pilze?\b/;
const NOT_GREENS = /saft|schorle|limo|sirup|marmelade|konfitüre|kuchen|torte|strudel|joghurt|quark|eis\b|schokolade|müsli|riegel|chips|ketchup|mark\b|soße|sauce|dressing|brot|tee\b|likör|wein|fleischsalat|wurstsalat|nudelsalat|kartoffelsalat|eiersalat|nudel|pizza|suppe|öl\b|essig|shake|bonbon|gummi|püree/;
function greens(items: Item[]) {
  let grams = 0;
  for (const i of items) {
    const g = groupOf(i), name = clean(i.name);
    if (g ? !"FG".includes(g) || /saft|nektar/.test(name) : !GREENS.test(name) || NOT_GREENS.test(name)) continue;
    if (i.unit !== "g") return null;
    grams += i.amount;
  }
  return grams;
}

/** Zutaten statt der Portion, solange es das Rezept noch gibt. Der Name des Rezepts zählt mit, das Gewicht steckt in den Zutaten. */
function parts(e: Entry, recipes: Map<string, Recipe>): Item[] {
  const r = e.recipeId ? recipes.get(e.recipeId) : undefined;
  return r ? r.items.map((i) => ({ ...i, amount: (i.amount * e.amount) / Math.max(r.portions, 0.01) })) : [e];
}

/** Ab dieser Uhrzeit gilt Essen als spät, Koffein am Nachmittag ab 16 Uhr. */
const LATE = 21, AFTERNOON = 16;
/** Bis zu diesem Abstand gilt das Ziel als getroffen, wie in Pulswerk. */
const OVER = 150;
type Day = { date: ISODate; entries: Entry[]; goal?: Targets & { budget: number }; /** Als unvollständig markiert oder noch nicht vorbei. */ open: boolean; /** Üblicher Zucker der letzten Wochen überschritten, null ohne Vergleich. */ sweet: boolean | null };

/**
 * Ja und Nein zu dem, was sich aus den Einträgen sicher sagen lässt. Ein Nein gibt es nur für Tage, die vollständig aussehen.
 * Die Uhrzeit ist die des Eintragens. Wer später nachträgt, bekommt zu Uhrzeiten keine Antwort.
 */
export function answersOf({ date, entries, goal, open, sweet }: Day, recipes: Map<string, Recipe>): Answers {
  const items = entries.flatMap((e) => parts(e, recipes)), total = sum(entries.map(nutrientsOf)).total, kcal = total.kcal ?? 0, budget = goal?.budget ?? 2000;
  const meals = new Set(entries.map((e) => e.meal)), full = !open && meals.size >= 2 && kcal >= budget * 0.5;
  // „Nur Kalorien“ verrät nicht, was drin war.
  const vague = items.some((i) => i.unit === "quick" && !i.recipeId), known = full && !vague;
  const yes = new Set<string>(), no = new Set<string>(), say = (id: string, v: boolean | null) => { if (v !== null) (v ? yes : no).add(id); };
  const has = (id: RuleId) => items.some((i) => matches(i, id)), told = (id: string, hit: boolean) => say(id, hit || (known ? false : null));
  /** Stunde des Eintragens, null bei Nachgetragenem oder allem auf einmal. */
  const times = entries.map((e) => e.createdAt), bulk = meals.size > 1 && Math.max(...times) - Math.min(...times) < 3 * 3_600_000;
  const hour = (e: Entry) => (bulk || format(e.createdAt, "yyyy-MM-dd") !== date ? null : new Date(e.createdAt).getHours()), dated = !bulk && entries.every((e) => hour(e) !== null);
  const meat = has("fleisch"), fish = has("fisch"), milk = has("milch"), egg = has("ei");

  told("fleisch", meat); told("milch", milk); told("gluten", has("gluten")); told("fermentiert", has("fermentiert")); told("fastfood", has("fastfood")); told("energy", has("energy")); told("proteinshake", has("proteinshake"));
  told("alkohol", items.some(isAlcohol) || entries.some(isAlcohol));
  say("vegetarisch", meat || fish ? false : known ? true : null);
  say("vegan", meat || fish || milk || egg ? false : known ? true : null);
  for (const [id, find] of EXTRAS) if (items.some((i) => find.test(clean(i.name)))) yes.add(id);

  const coffee = entries.filter((e) => parts(e, recipes).some((i) => matches(i, "koffein"))), early = (e: Entry) => e.meal === "breakfast" || e.meal === "lunch";
  told("koffeinfrueh", coffee.length > 0);
  if (coffee.some((e) => !early(e) && (hour(e) ?? 0) >= AFTERNOON)) yes.add("koffein");
  else if (known && coffee.every((e) => early(e) || (hour(e) !== null && hour(e)! < AFTERNOON))) no.add("koffein");

  if (entries.some((e) => !early(e) && (hour(e) ?? 0) >= LATE)) yes.add("essen"); else if (full && dated) no.add("essen");
  say("fruehstueck", meals.has("breakfast") || (full ? false : null));
  if (entries.some((e) => e.meal === "snack" && (hour(e) ?? 0) >= 14 && hour(e)! < 18)) yes.add("snack"); else if (full && !meals.has("snack")) no.add("snack");

  const inMeal = (m: Meal) => sum(entries.filter((e) => e.meal === m).map(nutrientsOf)).total.kcal ?? 0, biggest = Math.max(...MEALS.map(inMeal));
  say("gross", biggest >= 1200 && biggest >= budget * 0.45 ? true : full ? false : null);
  if (sweet !== null) say("zucker", sweet || (full ? false : null)); else if (total.sugar !== undefined) say("zucker", total.sugar >= 90 || (known ? false : null));
  const g = greens(items);
  if (g !== null) told("gemuese", g >= 400);
  if (goal && total.protein !== undefined) say("protein", total.protein >= goal.protein || (known ? false : null));
  if (known && total.carbs !== undefined && kcal) { say("kohlenhydrate", (total.carbs * 4) / kcal >= 0.55); say("lowcarb", total.carbs < 130); }
  // Gegessenes wird nicht weniger: Deutlich über dem Ziel steht der Überschuss schon am laufenden Tag fest.
  if (!full && goal && kcal > goal.budget + OVER) { yes.add("ueberschuss"); no.add("defizit"); }
  return { yes: [...yes].sort(), no: [...no].sort(), ...(full && { kcal: Math.round(kcal), ...(goal && { goal: Math.round(goal.budget) }) }) };
}

/** Ist der Zucker auffällig, wie im Kalender der Auswertung? Dort und hier gilt dasselbe. */
export function sweetDays(entries: Entry[], incomplete: Set<ISODate>, from: ISODate) {
  const hits = findHabits(entries, incomplete, from), sugar = new Set(entries.filter((e) => !incomplete.has(e.date) && nutrientsOf(e).sugar !== undefined).map((e) => e.date));
  return (date: ISODate) => (hits.get(date)?.some((h) => h.habit === "sugar") ? true : [...sugar].filter((d) => d < date).length >= MIN_DAYS && sugar.has(date) ? false : null);
}
