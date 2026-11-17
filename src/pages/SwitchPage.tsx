import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import type { Gym } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { NavRow } from "@/components/AppLayout";
import { ErrorNote } from "@/components/Legend";
import Spinner from "@/components/Spinner";
import WallSwitcher from "@/components/WallSwitcher";

interface State {
  gymId?: string;
  wallId?: string;
  /** Where "Zurück" leads. */
  from?: string;
}

function GymWalls({ gym, wallId, onPick, onAddWall }: { gym: Gym; wallId?: string; onPick: (id: string) => void; onAddWall: () => void }) {
  const walls = useQuery({ queryKey: ["walls", gym.id], queryFn: () => api.listWalls(gym.id) });
  if (walls.isLoading) return <Spinner className="py-4" />;
  return (
    <ul className="pb-2 pl-4">
      {walls.data?.map((wall) => (
        <li key={wall.id}>
          <button
            type="button"
            onClick={() => onPick(wall.id)}
            className="flex min-h-[56px] w-full items-center gap-3 rounded-lg py-1.5 pl-3 pr-4 text-left active:bg-secondary"
          >
            <img src={wall.thumb_url} alt="" loading="lazy" className="h-11 w-16 shrink-0 rounded-md bg-secondary object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px]">{wall.name}</span>
              <span className="tabular block truncate text-[13px] text-muted-foreground">{wall.boulder_count} Boulder</span>
            </span>
            {wall.id === wallId && <Check className="h-5 w-5 shrink-0 text-primary" strokeWidth={3} aria-label="Aktuelle Wand" />}
          </button>
        </li>
      ))}
      {walls.data?.length === 0 && <li className="px-3 py-2 text-[15px] text-muted-foreground">Noch keine Wand in dieser Halle.</li>}
      {gym.can_manage && (
        <li>
          <button type="button" onClick={onAddWall} className="flex min-h-[44px] w-full items-center gap-2 rounded-lg pl-3 pr-4 text-left text-[15px] text-primary active:bg-secondary">
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            Neue Wand in dieser Halle
          </button>
        </li>
      )}
    </ul>
  );
}

/** Full page for choosing gym and wall, with search. */
export default function SwitchPage() {
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as State;
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(state.gymId ?? null);
  const [create, setCreate] = useState<{ view: "new-gym" | "new-wall"; gymId?: string } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const gyms = useQuery({ queryKey: ["gyms"], queryFn: () => api.listGyms() });

  // With many gyms the search is what people want first.
  useEffect(() => {
    if ((gyms.data?.length ?? 0) > 6) searchRef.current?.focus();
  }, [gyms.data?.length]);

  const q = search.trim().toLowerCase();
  const list = (gyms.data ?? [])
    .filter((g) => !q || g.name.toLowerCase().includes(q) || g.location.toLowerCase().includes(q))
    // The current gym comes first.
    .sort((a, b) => Number(b.id === state.gymId) - Number(a.id === state.gymId));

  return (
    <>
      <NavRow to={state.from ?? "/"} label="Zurück" />
      <h1 className="title-large mt-1">Halle wählen</h1>

      <label className="mt-4 flex h-11 items-center gap-1.5 rounded-full bg-secondary px-3.5">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          ref={searchRef}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Halle oder Ort suchen"
          aria-label="Halle suchen"
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
        />
      </label>

      {gyms.isLoading && <Spinner />}
      {gyms.error && (
        <div className="mt-5">
          <ErrorNote>{errorMessage(gyms.error)}</ErrorNote>
        </div>
      )}
      {gyms.data && list.length === 0 && (
        <p className="mt-8 text-center text-[15px] text-muted-foreground">{q ? `Keine Halle passt zu „${search}“.` : "Es gibt noch keine Halle."}</p>
      )}

      {list.length > 0 && (
        <ul className="ios-list mt-5">
          {list.map((gym) => {
            const expanded = open === gym.id || (!!q && list.length === 1);
            return (
              <li key={gym.id}>
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : gym.id)}
                  aria-expanded={expanded}
                  className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left active:bg-secondary"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[17px] font-semibold">{gym.name}</span>
                      {gym.id === state.gymId && <span className="tag bg-primary/[0.14] text-primary">Aktuell</span>}
                    </span>
                    <span className="tabular block truncate text-[13px] text-muted-foreground">
                      {[gym.location, `${gym.wall_count} ${gym.wall_count === 1 ? "Wand" : "Wände"}`, `${gym.boulder_count} Boulder`]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200", expanded && "rotate-180")} strokeWidth={2.4} />
                </button>
                {expanded && (
                  <GymWalls
                    gym={gym}
                    wallId={state.wallId}
                    onPick={(id) => navigate(`/wall/${id}`, { replace: true })}
                    onAddWall={() => setCreate({ view: "new-wall", gymId: gym.id })}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Button type="button" variant="outline" size="lg" className="mt-6 w-full" onClick={() => setCreate({ view: "new-gym" })}>
        <Plus strokeWidth={2.6} />
        Neue Halle
      </Button>

      <WallSwitcher
        open={!!create}
        onOpenChange={(o) => !o && setCreate(null)}
        gymId={create?.gymId}
        initialView={create?.view ?? "new-gym"}
      />
    </>
  );
}
