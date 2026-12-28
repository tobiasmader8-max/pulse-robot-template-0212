import { useEffect, useRef, useState } from "react";
import { Camera, CookingPot, Plus, ScanBarcode, Search } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isISODate } from "@/lib/dates";
import { aiOrder } from "@/lib/ai";
import { useSettings } from "@/lib/db";
import { putPhoto } from "@/lib/photo-inbox";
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

  // Wer im Tagebuch einen anderen Tag ansieht, trägt auch dort ein.
  const date = new URLSearchParams(search).get("date"), day = isISODate(date) ? `&date=${date}` : "";
  const items = [
    { to: `/add?scan=1${day}`, label: "Barcode", icon: ScanBarcode, at: "-translate-x-[116px] -translate-y-[88px]" },
    { to: `/add?scan=food${day}`, label: "KI-Foto", icon: Camera, at: "-translate-x-[42px] -translate-y-[140px]" },
    { to: `/add?search=1${day}`, label: "Suche", icon: Search, at: "translate-x-[42px] -translate-y-[140px]" },
    { to: "/recipes", label: "Rezeptbuch", icon: CookingPot, at: "translate-x-[116px] -translate-y-[88px]" },
  ];
  return (
    <>
      <div aria-hidden onClick={() => setOpen(false)} className={cn("fixed inset-0 -z-10 bg-background/85 transition-[opacity,visibility] duration-150", !open && "invisible opacity-0")} />
      <div className="relative">
        <button ref={button} type="button" aria-expanded={open} aria-controls="quick-menu" onClick={() => setOpen(!open)} className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-lg text-xs text-muted-foreground">
          <span className="grid h-7 w-12 place-items-center rounded-lg bg-primary text-primary-foreground"><Plus className={cn("size-5 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-45")} strokeWidth={1.5} aria-hidden /></span>
          Hinzufügen
        </button>
        <ul id="quick-menu" aria-label="Schnell eintragen" className="pointer-events-none absolute left-1/2 top-0">
          {items.map(({ to, label, icon: Icon, at }) => (
            <li key={label} className={cn("absolute -left-9 -top-3 transition-[transform,opacity,visibility] duration-200 ease-out motion-reduce:transition-none", open ? at : "invisible scale-50 opacity-0")}>
              <Link to={to} onClick={(e) => {
                setOpen(false);
                // Das iPhone öffnet die Kamera nur direkt aus dem Antippen heraus. Ohne Schlüssel erklärt die Seite, was fehlt.
                if (label === "KI-Foto" && canShoot) { e.preventDefault(); camera.current?.click(); }
              }} className="pointer-events-auto flex w-[72px] flex-col items-center gap-1 rounded-lg text-xs font-medium">
                <span className="grid size-14 place-items-center rounded-full border bg-card"><Icon className="size-6" strokeWidth={1.5} aria-hidden /></span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden data-testid="quick-camera" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) { putPhoto(f); navigate(`/add?scan=food${day}`); }
        }} />
      </div>
    </>
  );
}
