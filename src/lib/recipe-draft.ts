/** Unfertiges Rezept, damit Zurück, Neuladen und ein Wechsel in eine andere App nichts kosten. */
const KEY = "tagwaage-rezept:";
/** Ein neues oder bearbeitetes Rezept überdauert auch das Schließen der App, eine vorausgefüllte Mahlzeit nur die Sitzung. */
const store = (kept: boolean) => (kept ? localStorage : sessionStorage);

export function readDraft<T>(id: string, kept: boolean): T | undefined {
  try {
    return (JSON.parse(store(kept).getItem(KEY + id) ?? "null") as T | null) ?? undefined;
  } catch {
    return undefined;
  }
}
export function writeDraft(id: string, kept: boolean, draft: unknown) {
  try {
    if (draft === undefined) store(kept).removeItem(KEY + id);
    else store(kept).setItem(KEY + id, JSON.stringify(draft));
  } catch {
    // Kein Speicher frei: Der Entwurf lebt dann nur, solange die Seite offen ist.
  }
}
export function clearRecipeDrafts() {
  try {
    for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (k.startsWith(KEY)) s.removeItem(k);
  } catch {
    // Ohne Speicher gibt es auch keine Entwürfe.
  }
}
