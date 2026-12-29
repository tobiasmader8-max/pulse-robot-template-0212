import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import * as Menu from "@radix-ui/react-context-menu";
import { Copy, Trash2 } from "lucide-react";
import { MENU, MENU_ITEM } from "@/components/kit";
import { haptic } from "@/lib/haptic";
import { cn } from "@/lib/utils";

const OPEN = 160, HOLD = 450, MENU_WIDTH = 256;

export const RowItem = ({ className, ...p }: Menu.ContextMenuItemProps) => <Menu.Item className={cn(MENU_ITEM, "gap-3 px-3 [&_svg]:size-5", className)} {...p} />;
export const RowLabel = (p: Menu.ContextMenuLabelProps) => <Menu.Label className="px-3 pb-1 pt-2 text-sm" {...p} />;
export const RowLine = () => <Menu.Separator className="mx-3 my-1 h-px bg-foreground/10" />;

/** Zeile einer Liste: nach links wischen zeigt Kopieren und Löschen, ganz durchwischen löscht, lange drücken öffnet das Menü. */
export function SwipeRow({ onCopy, onDelete, menu, fresh, children }: { /** Gerade eingetragen: kurz hervorheben */ fresh?: boolean; onCopy: () => void; onDelete: () => void; menu: ReactNode; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const x = useRef(0);
  const held = useRef(false);
  const remove = useRef(onDelete);
  remove.current = onDelete;
  const [active, setActive] = useState(false);
  const [full, setFull] = useState(false);

  const place = useCallback((to: number, ms = 0) => {
    x.current = to;
    const s = row.current!.style;
    s.transition = ms ? `transform ${ms}ms cubic-bezier(0.32, 0.72, 0, 1)` : "";
    s.transform = to || ms ? `translateX(${to}px)` : "";
  }, []);
  const shut = useCallback(() => { place(0, 250); setActive(false); setFull(false); }, [place]);

  useEffect(() => {
    const el = row.current!;
    let from: { x: number; y: number; base: number } | undefined, moving = false, last = { x: 0, t: 0 }, speed = 0, hold = 0;
    const start = (e: TouchEvent) => {
      window.clearTimeout(hold);
      held.current = false;
      moving = false;
      from = undefined;
      if (e.touches.length !== 1) return;
      const t = e.touches[0], target = e.target as Element;
      from = { x: t.clientX, y: t.clientY, base: x.current };
      last = { x: t.clientX, t: e.timeStamp };
      speed = 0;
      if (x.current) return;
      hold = window.setTimeout(() => {
        held.current = true;
        from = undefined;
        haptic();
        target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: Math.max(12, Math.min(t.clientX, window.innerWidth - MENU_WIDTH - 14)), clientY: t.clientY }));
      }, HOLD);
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const t = e.touches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
      if (!moving) {
        if (Math.hypot(dx, dy) < 10) return;
        window.clearTimeout(hold);
        if (Math.abs(dx) < Math.abs(dy) * 1.2 || (dx > 0 && !from.base)) { from = undefined; return; }
        moving = true;
        setActive(true);
      }
      e.preventDefault();
      if (e.timeStamp > last.t) speed = (t.clientX - last.x) / (e.timeStamp - last.t);
      last = { x: t.clientX, t: e.timeStamp };
      place(Math.min(0, from.base + dx));
      setFull(-x.current > el.offsetWidth * 0.6);
    };
    const end = (e: TouchEvent) => {
      window.clearTimeout(hold);
      // Das Menü kann unter dem Finger aufgehen. Loslassen soll dann nichts darin auswählen.
      if (held.current && e.cancelable) e.preventDefault();
      const base = from?.base ?? 0, was = moving;
      from = undefined;
      moving = false;
      if (!was) return;
      if (e.type === "touchend" && -x.current > el.offsetWidth * 0.6) {
        place(-el.offsetWidth, 200);
        window.setTimeout(() => remove.current(), 200);
      } else if (speed < -0.35 || (speed < 0.35 && -x.current > (base ? OPEN * 0.7 : OPEN * 0.4))) { place(-OPEN, 250); setFull(false); }
      else shut();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      window.clearTimeout(hold);
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [place, shut]);

  // Eine Meldung am unteren Rand würde das Menü verdecken. Sie verschwindet nur so lange, wie es offen ist.
  const menuOpen = useCallback((on: boolean) => { document.documentElement.toggleAttribute("data-row-menu", on); }, []);
  useEffect(() => () => menuOpen(false), [menuOpen]);

  // Tippen woandershin schließt die Zeile.
  useEffect(() => {
    if (!active) return;
    const outside = (e: TouchEvent) => { if (!row.current?.parentElement?.contains(e.target as Node)) shut(); };
    document.addEventListener("touchstart", outside, { passive: true });
    return () => document.removeEventListener("touchstart", outside);
  }, [active, shut]);

  const button = "grid place-content-center justify-items-center gap-1 text-xs font-medium [&_svg]:size-5";
  return (
    <li data-swipe-row data-fresh={fresh || undefined} className="group relative -mx-4 overflow-hidden">
      <div className={cn("absolute inset-0 flex justify-end bg-muted", !active && "invisible")}>
        <button type="button" onClick={() => { shut(); onCopy(); }} className={cn(button, "w-20", full && "hidden")}><Copy strokeWidth={1.5} aria-hidden />Kopieren</button>
        <button type="button" onClick={onDelete} className={cn(button, "bg-destructive text-destructive-foreground", full ? "flex-1" : "w-20")}><Trash2 strokeWidth={1.5} aria-hidden />Löschen</button>
      </div>
      <Menu.Root onOpenChange={menuOpen}>
        <Menu.Trigger asChild>
          <div ref={row} className={cn("relative select-none bg-card px-4", fresh && "animate-fresh")} onClickCapture={(e) => {
            // Nach langem Drücken oder bei offener Zeile soll das Loslassen den Eintrag nicht öffnen.
            if (!held.current && !x.current) return;
            e.preventDefault();
            e.stopPropagation();
            held.current = false;
            if (x.current) shut();
          }}>
            <div className="border-b group-last:border-0">{children}</div>
          </div>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content collisionPadding={12} className={cn(MENU, "w-64 max-h-[var(--radix-context-menu-content-available-height)] origin-[var(--radix-context-menu-content-transform-origin)] overflow-y-auto")}>{menu}</Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </li>
  );
}
