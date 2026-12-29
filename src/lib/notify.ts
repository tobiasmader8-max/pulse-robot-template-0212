import { toast } from "sonner";

const open = new Set<string | number>();
/** Meldung mit Rückgängig. Bleibt länger stehen, damit man sie auch einhändig erreicht. */
export const undoable = (text: string, undo: () => unknown) =>
  void open.add(toast(text, { duration: 8000, action: { label: "Rückgängig", onClick: () => void undo() } }));
/** Räumt nur diese Meldungen weg, der Hinweis auf eine neue Version bleibt. */
export const clearUndoable = () => {
  for (const id of open) toast.dismiss(id);
  open.clear();
};
export const notSaved = () => toast.error("Nicht gespeichert. Versuche es noch einmal.");
