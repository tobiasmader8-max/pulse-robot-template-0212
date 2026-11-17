import type { AscentStyle, BoulderKind, Hold, HoldType } from "./types";

/** Whether a hold is marked with this type, as its first or second colour. */
export const holdHas = (hold: Hold, type: HoldType) => hold.type === type || hold.type2 === type;

export const HOLD_TYPES: { type: HoldType; label: string; color: string; text: string }[] = [
  { type: "start", label: "Start", color: "#34C759", text: "#04130a" },
  { type: "hold", label: "Griff", color: "#0A84FF", text: "#ffffff" },
  { type: "foot", label: "Tritt", color: "#FFCC00", text: "#1a1500" },
  { type: "top", label: "Top", color: "#FF3B30", text: "#ffffff" },
];

export const HOLD_META = Object.fromEntries(HOLD_TYPES.map((h) => [h.type, h])) as Record<
  HoldType,
  (typeof HOLD_TYPES)[number]
>;

export const GRADES = [
  "3", "4", "4+", "5", "5+",
  "6A", "6A+", "6B", "6B+", "6C", "6C+",
  "7A", "7A+", "7B", "7B+", "7C", "7C+",
  "8A", "8A+", "8B", "8B+", "8C",
];

/** Position on the grade scale; projects without a grade sort below everything. */
export const gradeIndex = (grade: string | null) => (grade ? GRADES.indexOf(grade) : -1);

export const KINDS: { value: BoulderKind; label: string }[] = [
  { value: "max", label: "Max" },
  { value: "tokt", label: "TOKT" },
  { value: "endurance", label: "Ausdauer" },
];
export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.value, k.label])) as Record<BoulderKind, string>;

export const STYLE_LABEL: Record<AscentStyle, string> = {
  flash: "Flash",
  top: "Top",
  project: "Projekt",
};

export const formatDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
};

export const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : typeof e === "string" ? e : "Etwas ist schiefgelaufen.";
