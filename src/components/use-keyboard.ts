import { useEffect, useState } from "react";

const NO_KEYBOARD = ["radio", "checkbox", "file", "date", "button", "submit"];
const isText = (el: EventTarget | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NO_KEYBOARD.includes(el.type));
/** Die Tastatur verkleinert nur den sichtbaren Bereich, nicht das Dokument. */
const covered = () => !!window.visualViewport && document.documentElement.clientHeight - window.visualViewport.height * window.visualViewport.scale > 120;

/**
 * Ist die Bildschirmtastatur offen? Das iPhone verschiebt dann den sichtbaren Bereich, und fest stehende Leisten wandern mit.
 * Gilt sofort beim Antippen eines Textfelds und wird kurz darauf überprüft, denn der Fokus allein öffnet nicht immer eine Tastatur.
 */
export function useKeyboard() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let timer = 0;
    const check = () => setOpen(isText(document.activeElement) && covered());
    const later = (ms: number) => { window.clearTimeout(timer); timer = window.setTimeout(check, ms); };
    const focusIn = (e: FocusEvent) => {
      if (!isText(e.target)) return;
      if (matchMedia("(pointer: coarse)").matches) setOpen(true);
      later(700);
    };
    // Erst zeigen, wenn die Tastatur weggefahren ist.
    const focusOut = () => later(300);
    const resize = () => { if (covered()) check(); };
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", focusOut);
    window.visualViewport?.addEventListener("resize", resize);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", focusOut);
      window.visualViewport?.removeEventListener("resize", resize);
    };
  }, []);
  return open;
}
