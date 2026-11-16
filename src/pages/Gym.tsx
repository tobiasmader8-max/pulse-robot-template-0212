import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ChevronRight, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { prepareImage } from "@/lib/image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { NavRow } from "@/components/AppLayout";
import EditSheet from "@/components/EditSheet";
import { ErrorNote } from "@/components/Legend";
import Spinner from "@/components/Spinner";

function UploadDialog({ gymId, open, onOpenChange }: { gymId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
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
      const wall = await api.createWall({ gym_id: gymId, name: name.trim(), ...(await prepareImage(file)) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["walls", gymId] }),
        queryClient.invalidateQueries({ queryKey: ["gyms"] }),
      ]);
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

export default function Gym() {
  const { gymId = "" } = useParams();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const gym = useQuery({ queryKey: ["gym", gymId], queryFn: () => api.getGym(gymId) });
  const walls = useQuery({ queryKey: ["walls", gymId], queryFn: () => api.listWalls(gymId) });
  const queryClient = useQueryClient();

  // Load each wall's boulders ahead of the tap.
  useEffect(() => {
    walls.data?.slice(0, 8).forEach((wall) => {
      queryClient.setQueryData(["wall", wall.id], (old: unknown) => old ?? wall);
      queryClient.prefetchQuery({ queryKey: ["boulders", wall.id], queryFn: () => api.listBoulders(wall.id) });
    });
  }, [walls.data, queryClient]);

  if (gym.isLoading) return <Spinner />;
  if (gym.error || !gym.data) {
    return (
      <>
        <NavRow to="/" label="Hallen" />
        <ErrorNote>{errorMessage(gym.error ?? "Halle nicht gefunden.")}</ErrorNote>
      </>
    );
  }

  return (
    <>
      <NavRow to="/" label="Hallen">
        {user?.is_admin && (
          <Button variant="outline" size="icon" aria-label="Halle bearbeiten" onClick={() => setEditOpen(true)}>
            <Pencil />
          </Button>
        )}
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus strokeWidth={2.6} />
          Neue Wand
        </Button>
      </NavRow>

      <h1 className="title-large mt-1 break-words">{gym.data.name}</h1>
      {gym.data.location && <p className="mt-1 text-[15px] text-muted-foreground">{gym.data.location}</p>}

      {walls.isLoading && <Spinner />}
      {walls.error && (
        <div className="mt-5">
          <ErrorNote>{errorMessage(walls.error)}</ErrorNote>
        </div>
      )}

      {walls.data?.length === 0 && (
        <div className="mt-14 flex flex-col items-center px-6 text-center">
          <Camera className="h-12 w-12 text-muted-foreground" strokeWidth={1.4} />
          <h2 className="mt-4 text-[22px] font-bold">Noch keine Wand</h2>
          <p className="mt-1 max-w-[18rem] text-[15px] text-muted-foreground">
            Lade ein Foto einer Wand hoch. Du kannst beliebig viele Wände anlegen und darauf Boulder definieren.
          </p>
          <Button className="mt-6" onClick={() => setOpen(true)}>
            Erste Wand hochladen
          </Button>
        </div>
      )}

      {!!walls.data?.length && (
        <>
          <h2 className="section-label mt-7">Wände</h2>
          <ul className="ios-list mt-1.5">
            {walls.data.map((wall) => (
              <li key={wall.id}>
                <Link to={`/wall/${wall.id}`} className="flex items-center gap-3 py-2 pl-4 pr-3 active:bg-secondary">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-semibold">{wall.name}</p>
                    <p className="truncate text-[13px] text-muted-foreground">
                      {wall.boulder_count} Boulder · von {wall.creator_name}
                    </p>
                  </div>
                  <img
                    src={wall.thumb_url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-[4.75rem] shrink-0 rounded-lg bg-secondary object-cover"
                  />
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <UploadDialog gymId={gymId} open={open} onOpenChange={setOpen} />
      {user?.is_admin && (
        <EditSheet
          title="Halle bearbeiten"
          description="Name und Ort ändern. Wände und Boulder bleiben unverändert."
          fields={[
            { key: "name", label: "Name der Halle", placeholder: "Name", required: true },
            { key: "location", label: "Ort", placeholder: "Ort (optional)" },
          ]}
          values={{ name: gym.data.name, location: gym.data.location }}
          open={editOpen}
          onOpenChange={setEditOpen}
          onSave={async (v) => {
            const updated = await api.updateGym(gymId, { name: v.name, location: v.location });
            queryClient.setQueryData(["gym", gymId], updated);
            await queryClient.invalidateQueries();
          }}
        />
      )}
    </>
  );
}
