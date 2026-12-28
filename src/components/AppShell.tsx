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
      <nav aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1">
          {TABS.map(({ to, label, icon: Icon }, i) => (
            <Fragment key={to}>
            {i === 2 && <QuickMenu />}
            <NavLink to={to} end={to === "/"} className={({ isActive }) => cn("flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-xs", isActive ? "font-semibold text-foreground" : "text-muted-foreground")}>
              <span className="grid h-7 w-12 place-items-center rounded-lg"><Icon className="size-5" strokeWidth={1.5} aria-hidden /></span>
              {label}
            </NavLink>
            </Fragment>
          ))}
        </div>
      </nav>
    </>
  );
}
