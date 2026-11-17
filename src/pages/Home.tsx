import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Camera, ChevronDown, MapPin } from "lucide-react";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { lastWall } from "@/lib/prefs";
import { Button } from "@/components/ui/button";
import { ErrorNote } from "@/components/Legend";
import Spinner from "@/components/Spinner";
import WallSwitcher from "@/components/WallSwitcher";

/** "/" opens the wall used last; without one, the first gym that has a wall. */
export default function Home() {
  const [open, setOpen] = useState(false);
  const remembered = lastWall();
  const gyms = useQuery({ queryKey: ["gyms"], queryFn: () => api.listGyms(), enabled: !remembered });

  if (remembered) return <Navigate to={`/wall/${remembered}`} replace />;
  if (gyms.isLoading) return <Spinner />;
  if (gyms.error) return <ErrorNote>{errorMessage(gyms.error)}</ErrorNote>;

  const first = gyms.data?.find((g) => g.wall_count > 0) ?? gyms.data?.[0];
  if (first) return <Navigate to={`/gym/${first.id}`} replace />;

  return (
    <>
      <h1 className="title-large">Boulder</h1>
      <div className="mt-16 flex flex-col items-center px-6 text-center">
        <MapPin className="h-12 w-12 text-muted-foreground" strokeWidth={1.4} />
        <h2 className="mt-4 text-[22px] font-bold">Noch keine Halle</h2>
        <p className="mt-1 max-w-[18rem] text-[15px] text-muted-foreground">
          Lege zuerst eine Halle an. Darin lädst du das Foto deiner Spraywall hoch.
        </p>
        <Button className="mt-6" onClick={() => setOpen(true)}>
          Erste Halle anlegen
        </Button>
      </div>
      <WallSwitcher open={open} onOpenChange={setOpen} initialView="new-gym" />
    </>
  );
}

/** A gym opens on its first wall; a gym without walls shows how to add one. */
export function GymLanding() {
  const { gymId = "" } = useParams();
  const [view, setView] = useState<"new-wall" | null>(null);
  const navigate = useNavigate();
  const gym = useQuery({ queryKey: ["gym", gymId], queryFn: () => api.getGym(gymId) });
  const walls = useQuery({ queryKey: ["walls", gymId], queryFn: () => api.listWalls(gymId) });

  if (gym.isLoading || walls.isLoading) return <Spinner />;
  const error = gym.error ?? walls.error;
  if (error || !gym.data) {
    return (
      <>
        <h1 className="title-large">Boulder</h1>
        <div className="mt-5">
          <ErrorNote>{errorMessage(error ?? "Halle nicht gefunden.")}</ErrorNote>
        </div>
      </>
    );
  }
  if (walls.data?.[0]) return <Navigate to={`/wall/${walls.data[0].id}`} replace />;

  const g = gym.data;
  return (
    <>
      <button type="button" onClick={() => navigate("/switch", { state: { gymId: g.id, from: `/gym/${g.id}` } })} aria-label={`${g.name}. Halle wechseln`} className="block max-w-full text-left active:opacity-60">
        <span className="flex items-center gap-1.5">
          <span className="title-large truncate">{g.name}</span>
          <ChevronDown className="mt-1 h-6 w-6 shrink-0 text-muted-foreground" strokeWidth={2.6} />
        </span>
        {g.location && <span className="mt-0.5 block truncate text-[15px] text-muted-foreground">{g.location}</span>}
      </button>

      <div className="mt-14 flex flex-col items-center px-6 text-center">
        <Camera className="h-12 w-12 text-muted-foreground" strokeWidth={1.4} />
        <h2 className="mt-4 text-[22px] font-bold">Noch keine Wand</h2>
        <p className="mt-1 max-w-[19rem] text-[15px] text-muted-foreground">
          {g.can_manage
            ? "Lade ein Foto der Wand hoch. Die Griffe werden automatisch umrandet und du kannst sie danach korrigieren."
            : "In dieser Halle gibt es noch keine Wand. Wände legen die Admins der Halle an."}
        </p>
        {g.can_manage && (
          <Button className="mt-6" onClick={() => setView("new-wall")}>
            Wand hochladen
          </Button>
        )}
      </div>

      <WallSwitcher open={view !== null} onOpenChange={(o) => !o && setView(null)} gymId={g.id} initialView="new-wall" />
    </>
  );
}
