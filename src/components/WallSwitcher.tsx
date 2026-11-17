import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { prepareImage } from "@/lib/image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type View = "new-gym" | "new-wall";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gym that a new wall goes into. */
  gymId?: string;
  initialView?: View;
}

/** Sheet for adding a gym or a wall. */
export default function WallSwitcher({ open, onOpenChange, gymId, initialView = "new-gym" }: Props) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>(initialView);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!open) return;
    setView(initialView);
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
      setBusy("Wird hochgeladen…");
      const wall = await api.createWall({
        gym_id: gymId,
        name: name.trim(),
        ...(await prepareImage(file)),
        // Outlines are found on the next page, where they can be checked right away.
        hold_shapes: [],
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["walls", gymId] }),
        queryClient.invalidateQueries({ queryKey: ["gyms"] }),
      ]);
      go(`/wall/${wall.id}/shapes`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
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
                Fotografiere die Wand frontal, vollständig und gleichmäßig ausgeleuchtet –
                dann erkennt die KI die Griffe am besten.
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
                {busy || "Hochladen"}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
