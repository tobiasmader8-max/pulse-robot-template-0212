import { Fragment, Suspense, useEffect, type ReactNode } from "react";
import { BarChart3, BookOpen, Soup, Weight } from "lucide-react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { QuickMenu } from "@/components/QuickMenu";
import { clearBatch } from "@/features/add/log";
import { useTabSwipe } from "@/components/tab-swipe";
import { useKeyboard } from "@/components/use-keyboard";
import { cn } from "@/lib/utils";

const TABS = [
  { to: "/", label: "Tagebuch", icon: BookOpen },
  { to: "/recipes", label: "Rezepte", icon: Soup },
  { to: "/body", label: "Körper", icon: Weight },
  { to: "/stats", label: "Auswertung", icon: BarChart3 },
];
const PATHS = TABS.map((t) => t.to);

/** pages: Inhalt der vier Tabs, je Adresse. Alles andere kommt aus den Routen. */
export function AppShell({ pages }: { pages: Record<string, ReactNode> }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const typing = useKeyboard();
  const { box, index, peek, going } = useTabSwipe(PATHS, pathname);
  // Ein geöffnetes Rezept gehört in der Leiste weiter zu Rezepte.
  const active = going ?? TABS.findIndex((t) => pathname === t.to || (t.to !== "/" && pathname.startsWith(`${t.to}/`)));
  // Wer das Eintragen verlässt, fängt danach neu an zu zählen. Das Tagebuch hebt die Einträge vorher selbst hervor.
  useEffect(() => { if (pathname === "/body" || pathname === "/stats") clearBatch(); }, [pathname]);
  return (
    <>
      {index < 0 ? <Outlet /> : (
        <div ref={box} className="overflow-x-clip">
          {PATHS.filter((p) => p === pathname || p === peek).map((p) => (
            <div key={p} aria-hidden={p !== pathname || undefined} className={cn("bg-background", p !== pathname && "fixed inset-y-0 z-30 w-full overflow-hidden")}
              style={p === pathname ? undefined : { left: PATHS.indexOf(p) > index ? "100%" : "-100%" }}>
              <Suspense fallback={null}>{pages[p]}</Suspense>
            </div>
          ))}
        </div>
      )}
      <nav aria-label="Hauptnavigation" className={cn("pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2 pb-[max(0.75rem,calc(env(safe-area-inset-bottom)-0.75rem))]", typing && "hidden")}>
        <div className="pointer-events-auto relative mx-auto grid max-w-md grid-cols-[1fr_1fr_3.5rem_1fr_1fr] p-1">
          {/* Eigene Ebene: Das Glas darf die Symbole des Schnellmenüs nicht einschließen, sonst sehen sie den Inhalt dahinter nicht. */}
          <div aria-hidden className="glass absolute inset-0 -z-10 rounded-[2rem]" />
          <div aria-hidden className={cn("absolute bottom-1 left-1 top-1 -z-10 w-[calc((100%-4rem)/4)] rounded-[1.75rem] bg-foreground/10 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]", active < 0 && "opacity-0")}
            style={{ transform: `translateX(calc(${Math.max(0, active)} * 100% + ${active > 1 ? "3.5rem" : "0rem"}))` }} />
          {TABS.map(({ to, label, icon: Icon }, i) => (
            <Fragment key={to}>
            {i === 2 && <QuickMenu />}
            <Link to={to} onClick={(e) => {
              if (pathname !== to) return;
              // Noch einmal antippen: nach oben, im Tagebuch auch zurück zu heute.
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
              if (search) navigate(to, { replace: true });
            }} aria-current={i === active ? "page" : undefined} className={cn("flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.75rem] text-[11px] leading-none text-foreground max-[359px]:text-[10px] max-[359px]:tracking-tight", i === active && "font-semibold")}>
              <Icon className="size-5" strokeWidth={1.5} aria-hidden />
              {label}
            </Link>
            </Fragment>
          ))}
        </div>
      </nav>
    </>
  );
}
