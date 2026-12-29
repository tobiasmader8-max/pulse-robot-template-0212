import { useEffect, useRef, useState } from "react";
import { Smartphone } from "lucide-react";

/** Drehung des Handys in Grad, 0 im Hochformat. Nicht aus der Fenstergröße, sonst zählte auf Android auch die Tastatur. */
const tilt = () => {
  const angle = (window.orientation as number | undefined) ?? 0;
  const phone = matchMedia("(pointer: coarse)").matches && Math.min(window.innerWidth, window.innerHeight) < 500;
  return phone && Math.abs(angle) % 180 === 90 ? (angle === 90 ? 90 : -90) : 0;
};

/**
 * Das iPhone beachtet „orientation“ im Manifest nicht und kennt für Webseiten keine Sperre.
 * Quer gehalten ruht die App deshalb hinter dieser Fläche, die sich nicht mitdreht. Darunter bleibt alles, wie es war.
 */
export function Upright() {
  const [angle, setAngle] = useState(tilt);
  const cover = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let top = window.scrollY, was = tilt();
    const keep = () => { if (!was && !tilt()) top = window.scrollY; };
    const turn = () => {
      const now = tilt();
      setAngle(now);
      if (now) (document.activeElement as HTMLElement | null)?.blur?.();
      // Quer ist die Seite kürzer, dabei verrutscht die Stelle.
      if (was && !now) requestAnimationFrame(() => requestAnimationFrame(() => { window.scrollTo(0, top); was = 0; }));
      else was = now;
    };
    window.addEventListener("scroll", keep, { passive: true });
    window.addEventListener("orientationchange", turn);
    window.addEventListener("resize", turn);
    return () => {
      window.removeEventListener("scroll", keep);
      window.removeEventListener("orientationchange", turn);
      window.removeEventListener("resize", turn);
    };
  }, []);
  useEffect(() => {
    const el = cover.current;
    if (!el) return;
    // Berührungen hier dürfen darunter weder wischen noch ein offenes Fenster schließen.
    const stop = (e: Event) => { e.stopPropagation(); if (e.type === "touchmove") e.preventDefault(); };
    const types = ["pointerdown", "touchstart", "touchmove", "touchend", "click"];
    types.forEach((t) => el.addEventListener(t, stop, { passive: false }));
    return () => types.forEach((t) => el.removeEventListener(t, stop));
  }, [angle]);
  if (!angle) return null;
  return (
    <div ref={cover} className="pointer-events-auto fixed inset-0 z-[100] grid touch-none place-items-center bg-background">
      <div role="status" className="flex flex-col items-center gap-3 text-center" style={{ transform: `rotate(${-angle}deg)` }}>
        <Smartphone aria-hidden className="size-8 text-needle" strokeWidth={1.5} />
        <p className="text-lg font-semibold">Tagwaage bleibt hochkant</p>
        <p className="text-sm text-muted-foreground">Zurückdrehen und weitermachen</p>
      </div>
    </div>
  );
}
