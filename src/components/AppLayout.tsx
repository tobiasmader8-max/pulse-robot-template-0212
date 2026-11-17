import { Suspense } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Bookmark, BookOpen, CircleUserRound, Mountain } from "lucide-react";
import { navDirection } from "@/lib/navDirection";
import { cn } from "@/lib/utils";
import Spinner from "./Spinner";

const NAV = [
  { to: "/", label: "Boulder", icon: Mountain, end: true },
  { to: "/saved", label: "Gesichert", icon: Bookmark, end: false },
  { to: "/logbook", label: "Logbuch", icon: BookOpen, end: false },
  { to: "/profile", label: "Profil", icon: CircleUserRound, end: false },
];

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-7 w-7", className)} aria-hidden="true">
      <circle cx="20" cy="44" r="11" fill="none" stroke="#34C759" strokeWidth="6" />
      <circle cx="37" cy="27" r="9" fill="none" stroke="#0A84FF" strokeWidth="6" />
      <circle cx="50" cy="11" r="7" fill="none" stroke="#FF3B30" strokeWidth="6" />
    </svg>
  );
}

export default function AppLayout() {
  const { pathname } = useLocation();
  const direction = navDirection(pathname);
  /** The first tab stands for the whole browse area, not only "/". */
  const browsing = /^\/(wall|gym)\/|^\/switch$/.test(pathname);
  return (
    <div className="flex min-h-[100dvh] flex-col">
      {/* Desktop: translucent toolbar */}
      <header className="material sticky top-0 z-30 hidden border-b border-border/50 sm:block">
        <div className="mx-auto flex h-[52px] w-full max-w-4xl items-center px-5">
          <Link to="/" className="flex items-center gap-2 text-[17px] font-semibold" aria-label="Spraylog Startseite">
            <Logo />
            Spraylog
          </Link>
          <nav className="ml-auto flex gap-1">
            {NAV.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "rounded-full px-3.5 py-1.5 text-[15px] font-medium text-foreground/80 active:opacity-60",
                    (isActive || (to === "/" && browsing)) && "bg-primary/[0.14] text-primary",
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-28 pt-[max(1rem,var(--safe-top))] sm:px-5 sm:pb-12 sm:pt-6">
        <div key={pathname} className={`nav-${direction}`}>
          <Suspense fallback={<Spinner />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      {/* Phone: tab bar */}
      <nav className="material pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border/50 sm:hidden" aria-label="Hauptnavigation">
        <div className="grid h-[50px] grid-cols-4">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-muted-foreground",
                  (isActive || (to === "/" && browsing)) && "text-primary",
                )
              }
            >
              <Icon className="h-6 w-6" strokeWidth={1.8} />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

/** Top row of a detail page: back link on the left, actions on the right. */
export function NavRow({ to, label, children }: { to: string; label: string; children?: React.ReactNode }) {
  return (
    <div className="-mx-2 flex h-12 items-center justify-between gap-2">
      <Link to={to} className="flex h-11 min-w-0 items-center pr-3 text-[17px] text-primary active:opacity-60">
        <svg viewBox="0 0 12 20" className="mr-1 h-[21px] w-3 shrink-0" aria-hidden="true">
          <path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="truncate">{label}</span>
      </Link>
      <div className="flex shrink-0 items-center gap-2 pr-2">{children}</div>
    </div>
  );
}
