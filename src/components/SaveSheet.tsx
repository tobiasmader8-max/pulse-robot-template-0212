import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ListMusic } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import Spinner from "./Spinner";

interface Props {
  boulderId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Sheet that adds a boulder to (or removes it from) the user's playlists. */
export default function SaveSheet({ boulderId, open, onOpenChange }: Props) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const key = ["playlists", boulderId];
  const playlists = useQuery({ queryKey: key, queryFn: () => api.listPlaylists(boulderId), enabled: open });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["playlists"] });

  const toggle = async (playlistId: string, included: boolean) => {
    try {
      await api.setInPlaylist(playlistId, boulderId, included);
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const playlist = await api.createPlaylist(name.trim());
      await api.setInPlaylist(playlist.id, boulderId, true);
      setName("");
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>In Playlist sichern</DialogTitle>
          <DialogDescription>Playlists sind nur für dich sichtbar.</DialogDescription>
        </DialogHeader>

        {playlists.isLoading && <Spinner className="py-6" />}
        {!!playlists.data?.length && (
          <ul className="ios-list" style={{ "--separator-inset": "3.25rem" } as React.CSSProperties}>
            {playlists.data.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={p.contains}
                  onClick={() => toggle(p.id, !p.contains)}
                  className="flex min-h-[48px] w-full items-center gap-3 px-4 text-left active:bg-secondary"
                >
                  <ListMusic className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate text-[17px]">{p.name}</span>
                  <span className="tabular text-[15px] text-muted-foreground">{p.item_count}</span>
                  <Check className={p.contains ? "h-5 w-5 text-primary" : "h-5 w-5 opacity-0"} strokeWidth={3} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={create} className="ios-list flex items-center">
          <Input
            aria-label="Name der neuen Playlist"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Neue Playlist"
            maxLength={60}
          />
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="shrink-0 px-4 text-[17px] font-semibold text-primary active:opacity-60 disabled:opacity-35"
          >
            Anlegen
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
