import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { prepareImage } from "@/lib/image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ErrorNote } from "@/components/Legend";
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
      const wall = await api.createWall({ name: name.trim(), ...(await prepareImage(file)) });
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Neue Wand</DialogTitle>
          <DialogDescription>
            Fotografiere die Wand möglichst frontal und vollständig. Das Foto wird vor dem Upload automatisch
            verkleinert.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <label
            htmlFor="wall-file"
            className="flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl bg-card text-primary active:opacity-70"
          >
            {preview ? (
              <img src={preview} alt="Vorschau des gewählten Fotos" className="max-h-64 w-full object-contain" />
            ) : (
              <span className="flex flex-col items-center gap-2 py-10 text-[17px]">
                <Camera className="h-8 w-8" strokeWidth={1.6} />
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
          <div className="ios-list">
            <Input
              aria-label="Name der Wand"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name, z. B. Spraywall Keller"
              required
              maxLength={80}
            />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={busy || !file || !name.trim()}>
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
      <div className="flex items-end justify-between gap-3">
        <h1 className="title-large">Wände</h1>
        <Button size="sm" onClick={() => setOpen(true)} className="mb-1">
          <Plus strokeWidth={2.6} />
          Neue Wand
        </Button>
      </div>

      {isLoading && <Spinner />}
      {error && (
        <div className="mt-5">
          <ErrorNote>{errorMessage(error)}</ErrorNote>
        </div>
      )}

      {walls?.length === 0 && (
        <div className="mt-16 flex flex-col items-center px-6 text-center">
          <Camera className="h-12 w-12 text-muted-foreground" strokeWidth={1.4} />
          <h2 className="mt-4 text-[22px] font-bold">Noch keine Wand</h2>
          <p className="mt-1 max-w-[18rem] text-[15px] text-muted-foreground">
            Lade ein Foto deiner Spraywall hoch. Du kannst beliebig viele Wände anlegen und darauf Boulder
            definieren.
          </p>
          <Button className="mt-6" onClick={() => setOpen(true)}>
            Erste Wand hochladen
          </Button>
        </div>
      )}

      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {walls?.map((wall) => (
          <li key={wall.id}>
            <Link
              to={`/wall/${wall.id}`}
              className="block overflow-hidden rounded-2xl bg-card transition-transform duration-200 active:scale-[0.98]"
            >
              <img
                src={wall.thumb_url}
                alt=""
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] w-full bg-secondary object-cover"
              />
              <div className="px-4 py-3">
                <h2 className="truncate text-[17px] font-semibold">{wall.name}</h2>
                <p className="truncate text-[13px] text-muted-foreground">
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
