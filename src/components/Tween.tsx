import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const MS = 600;
/** Zuletzt gezeigte Werte, damit nach dem Eintragen vom alten Stand aus gezählt wird, obwohl die Seite neu aufgebaut ist. */
const seen = new Map<string, number[]>();

/** Zählt Zahlen weich auf ihren neuen Wert. Eine neue id, zum Beispiel ein anderer Tag, springt direkt. */
export function Tween({ id, values, children }: { id: string; values: number[]; children: (v: number[]) => ReactNode }) {
  const [now, setNow] = useState(() => seen.get(id) ?? values);
  const at = useRef({ id, v: now });
  const goal = useRef(values);
  goal.current = values;
  const target = values.join();
  useLayoutEffect(() => {
    const to = goal.current;
    const from = at.current.id === id ? at.current.v : (seen.get(id) ?? to);
    seen.set(id, to);
    const show = (v: number[]) => { at.current = { id, v }; setNow(v); };
    if (from.join() === target || matchMedia("(prefers-reduced-motion: reduce)").matches) return show(to);
    show(from);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const p = Math.min(1, Math.max(0, (t - start) / MS)), e = 1 - (1 - p) ** 3;
      show(p === 1 ? to : to.map((n, i) => from[i] + (n - from[i]) * e));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [id, target]);
  return <>{children(now)}</>;
}
