import type { AscentStyle, HoldType } from "./types";

export const HOLD_TYPES: { type: HoldType; label: string; color: string; text: string }[] = [
  { type: "start", label: "Start", color: "#22c55e", text: "#04130a" },
  { type: "hold", label: "Griff", color: "#3b82f6", text: "#ffffff" },
  { type: "foot", label: "Tritt", color: "#facc15", text: "#1a1500" },
  { type: "top", label: "Top", color: "#ef4444", text: "#ffffff" },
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

export const gradeIndex = (grade: string) => GRADES.indexOf(grade);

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
