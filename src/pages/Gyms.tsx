import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, MapPin, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ErrorNote } from "@/components/Legend";
import Spinner from "@/components/Spinner";

function NewGymDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setName("");
      setLocation("");
    }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const gym = await api.createGym({ name: name.trim(), location: location.trim() });
      await queryClient.invalidateQueries({ queryKey: ["gyms"] });
      onOpenChange(false);
      navigate(`/gym/${gym.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Neue Halle</DialogTitle>
          <DialogDescription>
            Eine Halle fasst mehrere Wände zusammen – das kann auch dein Keller oder deine Garage sein.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="ios-list">
            <Input
              aria-label="Name der Halle"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name, z. B. Boulderwelt"
              required
              maxLength={80}
            />
            <Input
              aria-label="Ort"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ort (optional)"
              maxLength={80}
            />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={busy || !name.trim()}>
            {busy ? "Wird angelegt…" : "Halle anlegen"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Gyms() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data: gyms, isLoading, error } = useQuery({ queryKey: ["gyms"], queryFn: () => api.listGyms() });

  // Load the walls of the first gyms ahead of the tap.
  useEffect(() => {
    gyms?.slice(0, 5).forEach((gym) => {
      queryClient.prefetchQuery({ queryKey: ["walls", gym.id], queryFn: () => api.listWalls(gym.id) });
      queryClient.setQueryData(["gym", gym.id], (old: unknown) => old ?? gym);
    });
  }, [gyms, queryClient]);

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <h1 className="title-large">Hallen</h1>
        <Button size="sm" onClick={() => setOpen(true)} className="mb-1">
          <Plus strokeWidth={2.6} />
          Neue Halle
        </Button>
      </div>

      {isLoading && <Spinner />}
      {error && (
        <div className="mt-5">
          <ErrorNote>{errorMessage(error)}</ErrorNote>
        </div>
      )}

      {gyms?.length === 0 && (
        <div className="mt-16 flex flex-col items-center px-6 text-center">
          <MapPin className="h-12 w-12 text-muted-foreground" strokeWidth={1.4} />
          <h2 className="mt-4 text-[22px] font-bold">Noch keine Halle</h2>
          <p className="mt-1 max-w-[18rem] text-[15px] text-muted-foreground">
            Lege zuerst eine Halle an. Darin kannst du beliebig viele Wände mit Foto hochladen.
          </p>
          <Button className="mt-6" onClick={() => setOpen(true)}>
            Erste Halle anlegen
          </Button>
        </div>
      )}

      {!!gyms?.length && (
        <ul className="ios-list mt-5">
          {gyms.map((gym) => (
            <li key={gym.id}>
              <Link to={`/gym/${gym.id}`} className="flex min-h-[60px] items-center gap-3 px-4 py-2 active:bg-secondary">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-semibold">{gym.name}</p>
                  <p className="truncate text-[13px] text-muted-foreground">
                    {[
                      gym.location,
                      `${gym.wall_count} ${gym.wall_count === 1 ? "Wand" : "Wände"}`,
                      `${gym.boulder_count} Boulder`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <NewGymDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
