import { useLayoutEffect, useRef, useState } from "react";

/** Breite eines Elements in Pixeln, damit Schrift in Diagrammen nicht mitschrumpft. */
export function useWidth<T extends Element>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(() => Math.min(window.innerWidth, 512) - 66);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth((old) => Math.round(el.getBoundingClientRect().width) || old);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}
