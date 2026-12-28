import { describe, expect, it } from "vitest";
import { nutrientsOf } from "@/lib/nutrition";
import { parseText } from "@/lib/paste";

const short = (t: string) => parseText(t).map((i) => ({ name: i.name, menge: `${i.amount} ${i.unit}`, ...Object.fromEntries(Object.entries(nutrientsOf(i)).map(([k, v]) => [k, Math.round((v as number) * 10) / 10])) }));

describe("Text einfügen", () => {
  it("liest eine Tabelle mit einer Zeile je Lebensmittel und lässt die Summe weg", () => {
    expect(short(`Klar! Hier die geschätzten Werte:

| Lebensmittel | Menge | Kalorien | Eiweiß | Kohlenhydrate | Fett |
|---|---|---|---|---|---|
| Reis, gekocht | 200 g | 260 kcal | 5,4 g | 56 g | 0,6 g |
| Hähnchenbrust | ca. 150 g | ~248 | 46,5 | 0 | 5,4 |
| **Gesamt** | 350 g | **508 kcal** | 51,9 g | 56 g | 6 g |

Willst du es genauer wissen?`)).toEqual([
      { name: "Reis, gekocht", menge: "200 g", kcal: 260, protein: 5.4, carbs: 56, fat: 0.6 },
      { name: "Hähnchenbrust", menge: "150 g", kcal: 248, protein: 46.5, carbs: 0, fat: 5.4 },
    ]);
  });
  it("liest eine Tabelle mit einer Zeile je Nährwert und nimmt die Portion", () => {
    expect(short(`## Döner Kebab
| Nährwert | Pro 100 g | Pro Portion (350 g) |
|:--|--:|--:|
| Brennwert | 900 kJ / 215 kcal | 3150 kJ / 753 kcal |
| Eiweiß | 12 g | 42 g |
| Fett | 10 g | 35 g |
| davon gesättigte Fettsäuren | 4 g | 14 g |
| Kohlenhydrate | 18 g | 63 g |
| davon Zucker | 2 g | 7 g |
| Salz | 1,2 g | 4,2 g |`)).toEqual([{ name: "Döner Kebab", menge: "350 g", kcal: 753, protein: 42, fat: 35, satFat: 14, carbs: 63, sugar: 7, salt: 4.2 }]);
  });
  it("liest Werte pro 100 g und Tabellen mit Tabulator", () => {
    expect(short("Skyr Natur\nNährwerte\tpro 100 g\nKalorien\t63 kcal\nEiweiß\t11 g\nFett\t0,2 g")).toEqual([{ name: "Skyr Natur", menge: "100 g", kcal: 63, protein: 11, fat: 0.2 }]);
  });
  it("liest mehrere Lebensmittel als Spalten", () => {
    expect(short("| | Banane | Apfel |\n|---|---|---|\n| Kalorien | 105 | 95 |\n| Eiweiß | 1,3 g | 0,5 g |")).toEqual([
      { name: "Banane", menge: "1 portion", kcal: 105, protein: 1.3 }, { name: "Apfel", menge: "1 portion", kcal: 95, protein: 0.5 }]);
  });
  it("liest eine Liste unter einer Überschrift", () => {
    expect(short(`**Spaghetti Bolognese (ca. 400 g):**

- **Kalorien:** ca. 550–650 kcal
- **Eiweiß:** 30 g
- **Kohlenhydrate:** 70 g (davon Zucker 9 g)
- **Fett:** 18 g (27 %)
- davon ungesättigt: 11 g
- Ballaststoffe: 6 g

Das entspricht etwa 30 % deines Tagesbedarfs von 2.000 kcal.`)).toEqual([{ name: "Spaghetti Bolognese", menge: "400 g", kcal: 600, protein: 30, carbs: 70, sugar: 9, fat: 18, fiber: 6 }]);
  });
  it("liest ein Lebensmittel je Zeile", () => {
    expect(short("1. Haferflocken (80 g): 296 kcal, 10,8 g Eiweiß, 47 g Kohlenhydrate, 5,6 g Fett\n2. 250 ml Milch – 160 kcal | E 8 g\n- Banane: 105 kcal\n\nGesamt: 561 kcal")).toMatchObject([
      { name: "Haferflocken", menge: "80 g", kcal: 296, protein: 10.8, carbs: 47, fat: 5.6 }, { name: "Milch", menge: "250 ml", kcal: 160, protein: 8 }, { name: "Banane", menge: "1 portion", kcal: 105 }]);
  });
  it("liest einen Satz und Tausenderpunkte", () => {
    expect(short("Eine Pizza Margherita hat etwa 1.050 kcal, 42 g Protein, 120 g Kohlenhydrate und 40 g Fett.")).toEqual([{ name: "Pizza Margherita", menge: "1 portion", kcal: 1050, protein: 42, carbs: 120, fat: 40 }]);
  });
  it("nimmt nach pro 100 g die Portion", () => {
    expect(short("Lasagne\n\nPro 100 g:\n- Kalorien: 150 kcal\n- Eiweiß: 8 g\n\nPro Portion (400 g):\n- Kalorien: 600 kcal\n- Eiweiß: 32 g")).toEqual([{ name: "Lasagne", menge: "400 g", kcal: 600, protein: 32 }]);
  });
  it("nutzt die Summe, wenn sonst nichts da ist, und liest Englisch", () => {
    expect(short("Chicken Burrito\nTotal: 650 kcal, 38 g protein, 70 g carbs, 22 g fat")).toEqual([{ name: "Chicken Burrito", menge: "1 portion", kcal: 650, protein: 38, carbs: 70, fat: 22 }]);
  });
  it("verwechselt Namen und andere Stoffe nicht mit Nährwerten", () => {
    expect(short("Protein Riegel 60 g: 210 kcal, 20 g Protein")).toEqual([{ name: "Protein Riegel", menge: "60 g", kcal: 210, protein: 20 }]);
    expect(short("Milch 3,5 % Fett 250 ml: 160 kcal")).toMatchObject([{ menge: "250 ml", kcal: 160 }]);
    expect(short("Quark\n- 200 kcal\n- KH 8 g, E 24 g, F 1 g\n- Vitamin C 10 mg, Vitamin E: 5 mg\n- Natrium: 80 mg\n- Salz: 200 mg")).toEqual([{ name: "Quark", menge: "1 portion", kcal: 200, carbs: 8, protein: 24, fat: 1, salt: 0.2 }]);
  });
  it("lässt Begrüßung und Fragen nicht zum Namen werden", () => {
    expect(short("Klar, gerne!\n\nHier sind die ungefähren Nährwerte für einen Döner (350 g):\n\n- 🔥 Kalorien: 700 kcal\n- 💪 Eiweiß: 35 g\n\nSoll ich noch etwas berechnen?")).toEqual([{ name: "Döner", menge: "350 g", kcal: 700, protein: 35 }]);
    expect(short("Hier die Werte:\nKalorien: 300 kcal")).toEqual([{ name: "Eingefügt", menge: "1 portion", kcal: 300 }]);
  });
  it("trennt mehrere Überschriften", () => {
    expect(short("### 1. Rührei (150 g)\nKalorien: 230 kcal\nProtein: 15 g\n\n### 2. Brot (50 g)\nKalorien: 120 kcal\nProtein: 4 g\n\n### Gesamt\nKalorien: 350 kcal")).toEqual([
      { name: "Rührei", menge: "150 g", kcal: 230, protein: 15 }, { name: "Brot", menge: "50 g", kcal: 120, protein: 4 }]);
  });
  it("erfindet nichts", () => {
    expect(parseText("")).toEqual([]);
    expect(parseText("Ich brauche mehr Angaben. Wie groß war die Portion, etwa 200 g?")).toEqual([]);
    expect(parseText("Dein Tagesbedarf liegt bei 2.500 kcal.")).toEqual([]);
    expect(parseText("Butter: 74 kcal")[0].base).toEqual({ kcal: 74 });
  });
});
