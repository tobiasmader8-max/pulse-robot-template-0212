import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Check, ChevronRight, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { detectHolds, loadBitmap } from "@/lib/detect";
import { errorMessage } from "@/lib/holds";
import { prepareImage } from "@/lib/image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import Spinner from "./Spinner";

type View = "list" | "new-gym" | "new-wall";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The gym and wall currently shown, if any. */
  gymId?: string;
  wallId?: string;
  /** Start directly in one of the creation forms. */
  initialView?: View;
}

/** Sheet for switching gym and wall, with search, and for adding new ones. */
export default function WallSwitcher({ open, onOpenChange, gymId, wallId, initialView = "list" }: Props) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>(initialView);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState("");

  const gyms = useQuery({ queryKey: ["gyms"], queryFn: () => api.listGyms(), enabled: open });
  const walls = useQuery({
    queryKey: ["walls", gymId],
    queryFn: () => api.listWalls(gymId!),
    enabled: open && !!gymId,
  });

  useEffect(() => {
    if (!open) return;
    setView(initialView);
    setSearch("");
    setName("");
    setLocation("");
    setFile(null);
  }, [open, initialView]);

  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const go = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const createGym = async (e: FormEvent) => {
    e.preventDefault();
    setBusy("Wird angelegt…");
    try {
      const gym = await api.createGym({ name: name.trim(), location: location.trim() });
      await queryClient.invalidateQueries({ queryKey: ["gyms"] });
      go(`/gym/${gym.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy("");
    }
  };

  const createWall = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !gymId) return;
    try {
      setBusy("Griffe werden erkannt…");
      // Detection runs on this device; if it fails the wall is still created, just without outlines.
      const polygons = await loadBitmap(file)
        .then((bitmap) => detectHolds(bitmap))
        .catch(() => []);
      setBusy("Wird hochgeladen…");
      const wall = await api.createWall({
        gym_id: gymId,
        name: name.trim(),
        ...(await prepareImage(file)),
        hold_shapes: polygons.map((pts) => ({ id: crypto.randomUUID().slice(0, 13), pts })),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["walls", gymId] }),
        queryClient.invalidateQueries({ queryKey: ["gyms"] }),
      ]);
      toast.success(`${polygons.length} Griffe erkannt – bitte prüfen`);
      go(`/wall/${wall.id}/shapes`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy("");
    }
  };

  const q = search.trim().toLowerCase();
  const list = (gyms.data ?? []).filter((g) => !q || g.name.toLowerCase().includes(q) || g.location.toLowerCase().includes(q));
  const current = gyms.data?.find((g) => g.id === gymId);

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        {view === "list" && (
          <>
            <DialogHeader>
              <DialogTitle>Halle wechseln</DialogTitle>
              <DialogDescription>Wähle eine Halle und die Wand, an der du klettern willst.</DialogDescription>
            </DialogHeader>

            <label className="flex h-11 items-center gap-1.5 rounded-full bg-secondary px-3.5">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Halle oder Ort suchen"
                aria-label="Halle suchen"
                className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
              />
            </label>

            {gyms.isLoading && <Spinner className="py-6" />}
            {gyms.data && list.length === 0 && (
              <p className="py-2 text-center text-[15px] text-muted-foreground">
                {q ? `Keine Halle passt zu „${search}“.` : "Es gibt noch keine Halle."}
              </p>
            )}

            {list.length > 0 && (
              <ul className="ios-list">
                {list.map((gym) => {
                  const isCurrent = gym.id === gymId;
                  return (
                    <li key={gym.id}>
                      <button
                        type="button"
                        onClick={() => !isCurrent && go(`/gym/${gym.id}`)}
                        aria-current={isCurrent}
                        className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left active:bg-secondary"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[17px] font-semibold">{gym.name}</span>
                          <span className="block truncate text-[13px] text-muted-foreground">
                            {[gym.location, `${gym.wall_count} ${gym.wall_count === 1 ? "Wand" : "Wände"}`, `${gym.boulder_count} Boulder`]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        {isCurrent ? (
                          <Check className="h-5 w-5 shrink-0 text-primary" strokeWidth={3} />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
                        )}
                      </button>
                      {isCurrent && !q && (
                        <ul className="pb-2 pl-4">
                          {walls.data?.map((wall) => (
                            <li key={wall.id}>
                              <button
                                type="button"
                                onClick={() => go(`/wall/${wall.id}`)}
                                className="flex min-h-[52px] w-full items-center gap-3 rounded-lg py-1.5 pl-3 pr-4 text-left active:bg-secondary"
                              >
                                <img src={wall.thumb_url} alt="" loading="lazy" className="h-10 w-14 shrink-0 rounded-md bg-secondary object-cover" />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[15px] font-medium">{wall.name}</span>
                                  <span className="block truncate text-[13px] text-muted-foreground">{wall.boulder_count} Boulder</span>
                                </span>
                                {wall.id === wallId && <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={3} />}
                              </button>
                            </li>
                          ))}
                          {gym.can_manage && (
                            <li>
                              <button
                                type="button"
                                onClick={() => {
                                  setName("");
                                  setView("new-wall");
                                }}
                                className="flex min-h-[44px] w-full items-center gap-2 rounded-lg pl-3 pr-4 text-left text-[15px] text-primary active:bg-secondary"
                              >
                                <Plus className="h-4 w-4" strokeWidth={2.6} />
                                Neue Wand in dieser Halle
                              </button>
                            </li>
                          )}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <Button type="button" variant="outline" size="lg" onClick={() => setView("new-gym")}>
              <Plus strokeWidth={2.6} />
              Neue Halle
            </Button>
          </>
        )}

        {view === "new-gym" && (
          <>
            <DialogHeader>
              <DialogTitle>Neue Halle</DialogTitle>
              <DialogDescription>
                Eine Halle fasst mehrere Wände zusammen – das kann auch dein Keller sein. Du wirst Admin dieser Halle.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={createGym} className="space-y-4">
              <div className="ios-list">
                <Input aria-label="Name der Halle" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, z. B. Boulderwelt" required maxLength={80} />
                <Input aria-label="Ort" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Ort (optional)" maxLength={80} />
              </div>
              <Button type="submit" size="lg" className="w-full" disabled={!!busy || !name.trim()}>
                {busy || "Halle anlegen"}
              </Button>
            </form>
          </>
        )}

        {view === "new-wall" && (
          <>
            <DialogHeader>
              <DialogTitle>Neue Wand</DialogTitle>
              <DialogDescription>
                {current ? `In „${current.name}“. ` : ""}Fotografiere die Wand frontal, vollständig und gleichmäßig ausgeleuchtet –
                dann werden die Griffe am besten erkannt.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={createWall} className="space-y-4">
              <label
                htmlFor="wall-file"
                className="flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl bg-card text-primary active:opacity-70"
              >
                {preview ? (
                  <img src={preview} alt="Vorschau des gewählten Fotos" className="max-h-56 w-full object-contain" />
                ) : (
                  <span className="flex flex-col items-center gap-2 py-9 text-[17px]">
                    <Camera className="h-8 w-8" strokeWidth={1.6} />
                    Foto auswählen oder aufnehmen
                  </span>
                )}
                <input id="wall-file" type="file" accept="image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
              <div className="ios-list">
                <Input aria-label="Name der Wand" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, z. B. Spraywall 45°" required maxLength={80} />
              </div>
              <Button type="submit" size="lg" className="w-full" disabled={!!busy || !file || !name.trim()}>
                {busy || "Hochladen und Griffe erkennen"}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
