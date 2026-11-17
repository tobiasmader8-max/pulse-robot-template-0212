import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Heart, ListMusic, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ErrorNote } from "@/components/Legend";
import Spinner from "@/components/Spinner";

const ROW = "flex min-h-[56px] items-center gap-3 px-4 active:bg-secondary";
const ICON = "flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px]";

export default function Saved() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const liked = useQuery({ queryKey: ["likes"], queryFn: () => api.listLiked() });
  const playlists = useQuery({ queryKey: ["playlists"], queryFn: () => api.listPlaylists() });

  useEffect(() => {
    if (!open) setName("");
  }, [open]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createPlaylist(name.trim());
      await queryClient.invalidateQueries({ queryKey: ["playlists"] });
      setOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const error = liked.error ?? playlists.error;

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <h1 className="title-large">Gesichert</h1>
        <Button size="sm" onClick={() => setOpen(true)} className="mb-1">
          <Plus strokeWidth={2.6} />
          Neue Playlist
        </Button>
      </div>

      {error && (
        <div className="mt-5">
          <ErrorNote>{errorMessage(error)}</ErrorNote>
        </div>
      )}

      <ul className="ios-list mt-5" style={{ "--separator-inset": "4rem" } as React.CSSProperties}>
        <li>
          <Link to="/playlist/likes" className={ROW}>
            <span className={`${ICON} bg-[#FF3B30] text-white`}>
              <Heart className="h-5 w-5" fill="currentColor" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[17px]">Gefällt mir</span>
            <span className="tabular text-[15px] text-muted-foreground">{liked.data?.length ?? ""}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
          </Link>
        </li>
      </ul>

      <h2 className="section-label mt-7">Playlists</h2>
      {playlists.isLoading && <Spinner />}
      {playlists.data?.length === 0 && (
        <p className="mt-1.5 rounded-xl bg-card px-4 py-3 text-[15px] text-muted-foreground">
          Noch keine Playlist. Lege eine an oder tippe bei einem Boulder oben rechts auf das Lesezeichen.
        </p>
      )}
      {!!playlists.data?.length && (
        <ul className="ios-list mt-1.5" style={{ "--separator-inset": "4rem" } as React.CSSProperties}>
          {playlists.data.map((p) => (
            <li key={p.id}>
              <Link to={`/playlist/${p.id}`} className={ROW}>
                <span className={`${ICON} bg-primary text-primary-foreground`}>
                  <ListMusic className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[17px]">{p.name}</span>
                <span className="tabular text-[15px] text-muted-foreground">{p.item_count}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Neue Playlist</DialogTitle>
            <DialogDescription>Sammle Boulder, z. B. Projekte oder ein Aufwärmprogramm.</DialogDescription>
          </DialogHeader>
          <form onSubmit={create} className="space-y-4">
            <div className="ios-list">
              <Input
                aria-label="Name der Playlist"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name"
                required
                maxLength={60}
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy || !name.trim()}>
              Anlegen
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
