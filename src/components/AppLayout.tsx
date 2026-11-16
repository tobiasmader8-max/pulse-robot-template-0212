import { Suspense } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Images, LogOut } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import Spinner from "./Spinner";

const NAV = [
  { to: "/", label: "Wände", icon: Images, end: true },
  { to: "/logbook", label: "Logbuch", icon: BookOpen, end: false },
];

export function Logo() {
  return (
    <span className="flex items-center gap-2 text-lg font-bold tracking-tight">
      <svg viewBox="0 0 64 64" className="h-7 w-7" aria-hidden="true">
        <circle cx="20" cy="44" r="11" fill="none" stroke="#22c55e" strokeWidth="6" />
        <circle cx="37" cy="27" r="9" fill="none" stroke="#3b82f6" strokeWidth="6" />
        <circle cx="50" cy="11" r="7" fill="none" stroke="#ef4444" strokeWidth="6" />
      </svg>
      Spraylog
    </span>
  );
}

export default function AppLayout() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const signOut = async () => {
    await api.signOut();
    queryClient.clear();
  };

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-6 px-4">
          <Link to="/" aria-label="Spraylog Startseite">
            <Logo />
          </Link>
          <nav className="hidden gap-1 sm:flex">
            {NAV.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                    isActive && "bg-secondary text-foreground",
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-1">
            <span className="truncate text-sm text-muted-foreground">{user?.username}</span>
            <button
              onClick={signOut}
              aria-label="Abmelden"
              title="Abmelden"
              className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        {api.mode === "local" && (
          <p className="border-t border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-center text-xs text-amber-200">
            Demo-Modus: Daten bleiben nur auf diesem Gerät (Supabase noch nicht verbunden).
          </p>
        )}
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 sm:pb-10">
        <Suspense fallback={<Spinner />}>
          <Outlet />
        </Suspense>
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur sm:hidden">
        <div className="grid grid-cols-2">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center gap-0.5 py-2 text-xs font-medium text-muted-foreground",
                  isActive && "text-primary",
                )
              }
            >
              <Icon className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
