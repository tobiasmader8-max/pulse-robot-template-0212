import { useEffect, useState } from "react";

const NO_KEYBOARD = ["radio", "checkbox", "file", "date", "button", "submit"];
const isText = (el: EventTarget | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NO_KEYBOARD.includes(el.type));
/** Die Tastatur verkleinert nur den sichtbaren Bereich, nicht das Dokument. */
const covered = () => !!window.visualViewport && document.documentElement.clientHeight - window.visualViewport.height * window.visualViewport.scale > 120;

/**
 * Ist die Bildschirmtastatur offen? Das iPhone verschiebt dann den sichtbaren Bereich, und fest stehende Leisten wandern mit.
 * Gilt sofort beim Antippen eines Textfelds und wird kurz darauf überprüft. Setzt die App selbst den Cursor, öffnet das iPhone
 * oft keine Tastatur. Dann zählt erst der verdeckte Bereich, sonst verschwänden die Leisten für einen Moment.
 */
export function useKeyboard() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let timer = 0, tapped = 0;
    const check = () => setOpen(isText(document.activeElement) && covered());
    const later = (ms: number) => { window.clearTimeout(timer); timer = window.setTimeout(check, ms); };
    const down = (e: PointerEvent) => {
      const el = e.target as Element;
      tapped = isText(el) || isText(el.closest?.("label")?.control ?? null) ? performance.now() : 0;
    };
    const focusIn = (e: FocusEvent) => {
      if (!isText(e.target)) return;
      if (matchMedia("(pointer: coarse)").matches && tapped && performance.now() - tapped < 1000) setOpen(true);
      later(700);
    };
    // Erst zeigen, wenn die Tastatur weggefahren ist.
    const focusOut = () => later(300);
    const resize = () => { if (covered()) check(); };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", focusOut);
    window.visualViewport?.addEventListener("resize", resize);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", focusOut);
      window.visualViewport?.removeEventListener("resize", resize);
    };
  }, []);
  return open;
}

/**
 * Öffnet die Tastatur schon beim Antippen, bevor es das eigentliche Feld gibt. Das iPhone erlaubt das nur direkt aus der Berührung heraus.
 * Das Hilfsfeld verschwindet, sobald das richtige Feld den Cursor übernimmt.
 */
export function callKeyboard() {
  if (!matchMedia("(pointer: coarse)").matches) return;
  const el = document.createElement("input");
  el.setAttribute("aria-hidden", "true");
  el.tabIndex = -1;
  // Ab 16 px zoomt das iPhone beim Hineintippen nicht.
  el.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none";
  document.body.append(el);
  const gone = () => { window.clearTimeout(timer); el.removeEventListener("blur", gone); window.setTimeout(() => el.remove()); };
  const timer = window.setTimeout(gone, 1500);
  el.addEventListener("blur", gone);
  el.focus({ preventScroll: true });
}
