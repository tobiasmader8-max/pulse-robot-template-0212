import type { Food } from "../db";
import type { NutrientKey } from "../nutrition";

type File = { keys: NutrientKey[]; foods: [code: string, name: string, ...values: (number | null)[]][] };

/** Bundeslebensmittelschlüssel 4.0, Max Rubner-Institut, CC BY 4.0. Liegt in der App und geht offline. */
export async function blsAll(): Promise<Food[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}bls.json`);
  if (!res.ok) throw new Error("bls.json fehlt");
  const { keys, foods } = (await res.json()) as File;
  return foods.map(([code, name, ...values]) => ({
    id: `bls:${code}`,
    source: "bls",
    name,
    basis: "g",
    per100: Object.fromEntries(keys.flatMap((k, i) => (values[i] === null ? [] : [[k, values[i]]]))),
    servings: [],
    updatedAt: 0,
  }));
}
