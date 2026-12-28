import { useEffect, useLayoutEffect, useRef } from "react";
import type { Location, NavigationType } from "react-router-dom";

const tops = new Map<string, number>();

/** Zurück führt an die Stelle, an der man war. Vorwärts beginnt jede Seite oben. */
export function useScrollMemory({ key, pathname }: Location, type: NavigationType) {
  const now = useRef(key), path = useRef(pathname);
  useEffect(() => {
    window.history.scrollRestoration = "manual";
    const save = () => tops.set(now.current, window.scrollY);
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, []);
  useLayoutEffect(() => {
    const moved = path.current !== pathname;
    now.current = key;
    path.current = pathname;
    if (!moved) return;
    const top = type === "POP" ? (tops.get(key) ?? 0) : 0;
    // Die Einträge kommen erst kurz nach der Seite aus der Datenbank, vorher ist sie zu kurz.
    const until = performance.now() + 800;
    let frame = 0;
    const go = () => {
      window.scrollTo(0, top);
      if (Math.abs(window.scrollY - top) > 1 && performance.now() < until) frame = requestAnimationFrame(go);
    };
    const stop = () => cancelAnimationFrame(frame);
    go();
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    return () => {
      stop();
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("wheel", stop);
    };
  }, [key, pathname, type]);
}
