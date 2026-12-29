import { useEffect, useRef, useState } from "react";
import { Camera, Plus, ScanBarcode, Search, Soup } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isISODate } from "@/lib/dates";
import { isMeal } from "@/lib/db";
import { aiOrder } from "@/lib/ai-config";
import { useSettings } from "@/lib/db";
import { putPhoto } from "@/lib/photo-inbox";
import { callKeyboard } from "@/components/use-keyboard";
import { cn } from "@/lib/utils";

/** Mittlerer Knopf der Leiste: öffnet im Bogen darüber die Wege zum schnellen Eintragen. */
export function QuickMenu() {
  const { key, search } = useLocation();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const ai = useSettings()?.ai;
  const canShoot = !!ai && aiOrder(ai).length > 0;
  useEffect(() => setOpen(false), [key]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  // Solange der Bogen offen ist, bleibt die Seite dahinter stehen.
  useEffect(() => {
    if (!open) return;
    const stay = (e: Event) => e.preventDefault();
    document.addEventListener("touchmove", stay, { passive: false });
    document.addEventListener("wheel", stay, { passive: false });
    return () => {
      document.removeEventListener("touchmove", stay);
      document.removeEventListener("wheel", stay);
    };
  }, [open]);

  // Wer im Tagebuch einen anderen Tag ansieht, trägt auch dort ein.
  const params = new URLSearchParams(search), date = params.get("date"), meal = params.get("meal");
  const slot = [isISODate(date) && `date=${date}`, isMeal(meal) && `meal=${meal}`].filter(Boolean).join("&"), more = slot && `&${slot}`;
  const items = [
    { to: `/add?scan=1${more}`, label: "Barcode", icon: ScanBarcode, at: "-translate-x-[116px] -translate-y-[88px]" },
    { to: `/add?scan=food${more}`, label: "Foto", icon: Camera, at: "-translate-x-[42px] -translate-y-[140px]" },
    { to: `/add?search=1${more}`, label: "Suche", icon: Search, at: "translate-x-[42px] -translate-y-[140px]" },
    { to: `/recipes${slot && `?${slot}`}`, label: "Rezepte", icon: Soup, at: "translate-x-[116px] -translate-y-[88px]" },
  ];
  return (
    <>
      <div aria-hidden data-quick-open={open || undefined} onClick={() => setOpen(false)} className={cn("pointer-events-auto fixed inset-0 -z-20 bg-background/75 backdrop-blur-sm transition-[opacity,visibility] duration-150", !open && "invisible opacity-0")} />
      <div className="relative grid place-items-center">
        <button ref={button} type="button" aria-expanded={open} aria-controls="quick-menu" onClick={() => setOpen(!open)} className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground transition-transform duration-150 active:scale-95">
          <Plus className={cn("size-6 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-45")} strokeWidth={1.5} aria-hidden />
          <span className="sr-only">Hinzufügen</span>
        </button>
        <ul id="quick-menu" aria-label="Schnell eintragen" className="pointer-events-none absolute left-1/2 top-0">
          {items.map(({ to, label, icon: Icon, at }) => (
            <li key={label} className={cn("absolute -left-9 -top-3 transition-[transform,visibility] duration-200 ease-out motion-reduce:transition-none", open ? at : "invisible scale-0")}>
              <Link to={to} onClick={(e) => {
                setOpen(false);
                if (label === "Suche") callKeyboard();
                // Das iPhone öffnet die Kamera nur direkt aus dem Antippen heraus. Ohne Schlüssel erklärt die Seite, was fehlt.
                if (label === "Foto" && canShoot) { e.preventDefault(); camera.current?.click(); }
              }} className="pointer-events-auto flex w-[72px] flex-col items-center gap-1 rounded-lg text-xs font-medium">
                <span className="grid size-14 place-items-center glass rounded-full"><Icon className="size-6" strokeWidth={1.5} aria-hidden /></span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden data-testid="quick-camera" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) { putPhoto(f); navigate(`/add?scan=food${more}`); }
        }} />
      </div>
    </>
  );
}
