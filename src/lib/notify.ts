import { toast } from "sonner";

const open = new Set<string | number>();
/** Kurze Bestätigung ohne Knopf. */
export const say = (text: string) => void open.add(toast(text, { duration: 2000 }));
/** Räumt nur diese Meldungen weg, der Hinweis auf eine neue Version bleibt. */
export const clearSaid = () => {
  for (const id of open) toast.dismiss(id);
  open.clear();
};
export const notSaved = () => toast.error("Nicht gespeichert. Versuche es noch einmal.");
