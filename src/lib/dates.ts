import { useEffect, useState } from "react";
import { format } from "date-fns";
import { de } from "date-fns/locale";

/** Kalendertage werden als "yyyy-MM-dd" geführt und in UTC gerechnet, damit die Zeitumstellung nichts verschiebt. */
export type ISODate = string;

const toUTC = (d: ISODate) => {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
};

export const isISODate = (s: unknown): s is ISODate => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = toUTC(s);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
};

export const todayISO = (): ISODate => format(new Date(), "yyyy-MM-dd");
export const addDays = (d: ISODate, n: number): ISODate =>
  new Date(toUTC(d) + n * 86_400_000).toISOString().slice(0, 10);
export const diffDays = (a: ISODate, b: ISODate) => Math.round((toUTC(a) - toUTC(b)) / 86_400_000);
export const lastDays = (end: ISODate, n: number) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));

export const formatDate = (d: ISODate, pattern = "d. MMMM yyyy") => {
  const [y, m, day] = d.split("-").map(Number);
  return format(new Date(y, m - 1, day), pattern, { locale: de });
};

export const relativeDay = (d: ISODate, today: ISODate) => {
  const n = diffDays(d, today);
  return n === 0 ? "Heute" : n === -1 ? "Gestern" : n === 1 ? "Morgen" : formatDate(d, "EEEE");
};

/** Aktueller Tag, der sich auch dann aktualisiert, wenn die App über Mitternacht offen bleibt. */
export function useToday() {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const update = () => setToday(todayISO());
    const timer = window.setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return today;
}
