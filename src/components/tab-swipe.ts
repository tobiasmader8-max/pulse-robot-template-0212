import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

const MS = 280;
/** Am linken Rand gehört die Geste dem iPhone (Zurück), im Diagramm wählt der Finger Werte, offene Fenster bleiben stehen. */
const EDGE = 24;
const BLOCKED = "[role=dialog],[role=alertdialog],[role=listbox],[role=menu],[data-quick-open]";

/**
 * Wischen zwischen den Tabs. Die Nachbarseite liegt während der Geste neben der aktuellen und folgt dem Finger.
 * Beide stehen als Kinder in box; nach dem Wechsel bleibt die Nachbarseite einfach stehen und wird nicht neu geladen.
 */
export function useTabSwipe(tabs: readonly string[], pathname: string) {
  const navigate = useNavigate();
  const index = tabs.indexOf(pathname);
  const box = useRef<HTMLDivElement>(null);
  const shift = useRef(0);
  const timer = useRef<number>();
  const [peek, setPeek] = useState<string>();
  const [going, setGoing] = useState<number>();

  const place = useCallback((x: number, ms = 0) => {
    shift.current = x;
    for (const el of box.current?.children ?? []) {
      const s = (el as HTMLElement).style;
      s.transition = ms ? `transform ${ms}ms cubic-bezier(0.32, 0.72, 0, 1)` : "";
      s.transform = x || ms ? `translateX(${x}px)` : "";
    }
  }, []);
  const reset = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    place(0);
    setPeek(undefined);
    setGoing(undefined);
  }, [place]);

  useLayoutEffect(() => {
    reset();
  }, [pathname, reset]);
  // Die Nachbarseite erscheint erst nach dem ersten Stück der Geste und muss dann schon mitgewandert sein.
  useLayoutEffect(() => { if (peek) place(shift.current); }, [peek, place]);

  useEffect(() => {
    if (index < 0) return;
    let from: { x: number; y: number } | undefined, moving = false, last = { x: 0, t: 0 }, speed = 0;
    const neighbour = (dx: number) => tabs[index + (dx < 0 ? 1 : -1)];

    const start = (e: TouchEvent) => {
      from = undefined;
      moving = false;
      const t = e.touches[0], el = e.target as Element;
      if (timer.current || e.touches.length !== 1 || t.clientX < EDGE || el.closest("nav,svg[tabindex],[data-swipe-row],[data-sonner-toaster]") || document.querySelector(BLOCKED)) return;
      from = { x: t.clientX, y: t.clientY };
      last = { x: t.clientX, t: e.timeStamp };
      speed = 0;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const t = e.touches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
      if (!moving) {
        if (Math.hypot(dx, dy) < 10) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.2) { from = undefined; return; }
        moving = true;
      }
      e.preventDefault();
      if (e.timeStamp > last.t) speed = (t.clientX - last.x) / (e.timeStamp - last.t);
      last = { x: t.clientX, t: e.timeStamp };
      const next = neighbour(dx);
      setPeek(next);
      place(next ? dx : dx / 4);
    };
    const end = (e: TouchEvent) => {
      if (!from || !moving) { from = undefined; return; }
      const dx = last.x - from.x, next = neighbour(dx), width = window.innerWidth;
      from = undefined;
      moving = false;
      const go = e.type === "touchend" && next && (Math.abs(dx) > width * 0.35 || (Math.abs(speed) > 0.35 && Math.sign(speed) === Math.sign(dx)));
      const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : MS;
      if (go) setGoing(tabs.indexOf(next));
      place(go ? Math.sign(dx) * width : 0, ms);
      timer.current = window.setTimeout(() => (go ? navigate(next) : reset()), ms);
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", end);
    };
  }, [index, tabs, navigate, place, reset]);

  return { box, index, peek: peek === pathname ? undefined : peek, going };
}
