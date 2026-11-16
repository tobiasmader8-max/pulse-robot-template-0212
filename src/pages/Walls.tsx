import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Upload } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { compressImage } from "@/lib/image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Spinner from "@/components/Spinner";

function UploadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!open) {
      setName("");
      setFile(null);
    }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const { blob, width, height } = await compressImage(file);
      const wall = await api.createWall({ name: name.trim(), image: blob, width, height });
      await queryClient.invalidateQueries({ queryKey: ["walls"] });
      onOpenChange(false);
      navigate(`/wall/${wall.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Wand hochladen</DialogTitle>
          <DialogDescription>
            Fotografiere die Wand möglichst frontal und vollständig. Das Foto wird vor dem Upload automatisch
            verkleinert.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="wall-name">Name der Wand</Label>
            <Input
              id="wall-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Spraywall Keller"
              required
              maxLength={80}
            />
          </div>
          <label
            htmlFor="wall-file"
            className="flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            {preview ? (
              <img src={preview} alt="Vorschau des gewählten Fotos" className="max-h-64 w-full object-contain" />
            ) : (
              <span className="flex flex-col items-center gap-2 py-10">
                <ImagePlus className="h-7 w-7" />
                Foto auswählen oder aufnehmen
              </span>
            )}
            <input
              id="wall-file"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <Button type="submit" className="w-full" disabled={busy || !file || !name.trim()}>
            {busy ? "Wird hochgeladen…" : "Hochladen"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Walls() {
  const [open, setOpen] = useState(false);
  const { data: walls, isLoading, error } = useQuery({ queryKey: ["walls"], queryFn: () => api.listWalls() });

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Wände</h1>
        <Button onClick={() => setOpen(true)}>
          <Upload className="h-4 w-4" />
          Wand hochladen
        </Button>
      </div>

      {isLoading && <Spinner />}
      {error && <p className="mt-8 text-sm text-red-300">{errorMessage(error)}</p>}

      {walls?.length === 0 && (
        <div className="mt-10 rounded-xl border border-dashed px-6 py-14 text-center">
          <ImagePlus className="mx-auto h-8 w-8 text-muted-foreground" />
          <h2 className="mt-3 font-semibold">Noch keine Wand vorhanden</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
            Lade ein Foto deiner Spraywall hoch – danach kannst du darauf Boulder definieren.
          </p>
          <Button className="mt-5" onClick={() => setOpen(true)}>
            Erste Wand hochladen
          </Button>
        </div>
      )}

      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {walls?.map((wall) => (
          <li key={wall.id}>
            <Link
              to={`/wall/${wall.id}`}
              className="group block overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/60"
            >
              <img
                src={wall.image_url}
                alt=""
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <div className="p-3">
                <h2 className="truncate font-semibold">{wall.name}</h2>
                <p className="text-sm text-muted-foreground">
                  {wall.boulder_count} Boulder · von {wall.creator_name}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <UploadDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
