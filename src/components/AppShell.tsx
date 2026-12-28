import { Fragment, useEffect } from "react";
import { BarChart3, BookOpen, Soup, Weight } from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { QuickMenu } from "@/components/QuickMenu";
import { cn } from "@/lib/utils";

const TABS = [
  { to: "/", label: "Tagebuch", icon: BookOpen },
  { to: "/recipes", label: "Rezepte", icon: Soup },
  { to: "/body", label: "Körper", icon: Weight },
  { to: "/stats", label: "Auswertung", icon: BarChart3 },
];

export function AppShell() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <Outlet />
      <nav aria-label="Hauptnavigation" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2 pb-[max(0.75rem,calc(env(safe-area-inset-bottom)-0.75rem))]">
        <div className="pointer-events-auto relative mx-auto grid max-w-md grid-cols-[1fr_1fr_3.5rem_1fr_1fr] p-1">
          {/* Eigene Ebene: Das Glas darf die Symbole des Schnellmenüs nicht einschließen, sonst sehen sie den Inhalt dahinter nicht. */}
          <div aria-hidden className="glass absolute inset-0 -z-10 rounded-[2rem]" />
          {TABS.map(({ to, label, icon: Icon }, i) => (
            <Fragment key={to}>
            {i === 2 && <QuickMenu />}
            <NavLink to={to} end={to === "/"} className={({ isActive }) => cn("flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.75rem] text-[11px] leading-none text-foreground transition-colors", isActive && "bg-foreground/10 font-semibold")}>
              <Icon className="size-5" strokeWidth={1.5} aria-hidden />
              {label}
            </NavLink>
            </Fragment>
          ))}
        </div>
      </nav>
    </>
  );
}
