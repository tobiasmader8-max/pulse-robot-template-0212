import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { STYLE_LABEL, errorMessage, formatDate, today } from "@/lib/holds";
import type { AscentStyle } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import ConfirmDelete from "@/components/ConfirmDelete";
import Legend, { GradeBadge } from "@/components/Legend";
import Spinner from "@/components/Spinner";
import WallCanvas from "@/components/WallCanvas";

const STYLES: AscentStyle[] = ["flash", "top", "project"];

function LogDialog({
  boulderId,
  open,
  onOpenChange,
}: {
  boulderId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [style, setStyle] = useState<AscentStyle>("top");
  const [attempts, setAttempts] = useState("");
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.logAscent({
        boulder_id: boulderId,
        style,
        attempts: style === "flash" ? 1 : attempts ? Number(attempts) : null,
        notes: notes.trim(),
        climbed_at: date,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ascents", boulderId] }),
        queryClient.invalidateQueries({ queryKey: ["my-ascents"] }),
        queryClient.invalidateQueries({ queryKey: ["boulders"] }),
      ]);
      toast.success(style === "project" ? "Versuch geloggt." : "Begehung geloggt. Stark!");
      setNotes("");
      setAttempts("");
      onOpenChange(false);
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
          <DialogTitle>Begehung loggen</DialogTitle>
          <DialogDescription>Der Eintrag landet in deinem Logbuch und ist für andere sichtbar.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Art der Begehung">
            {STYLES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={style === s}
                onClick={() => setStyle(s)}
                className={cn(
                  "h-11 rounded-lg border text-sm font-medium transition-colors",
                  style === s ? "border-primary bg-primary/15 text-primary" : "text-muted-foreground",
                )}
              >
                {STYLE_LABEL[s]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="log-date">Datum</Label>
              <Input id="log-date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="log-attempts">Versuche</Label>
              <Input
                id="log-attempts"
                type="number"
                inputMode="numeric"
                min={1}
                max={999}
                value={style === "flash" ? "1" : attempts}
                disabled={style === "flash"}
                onChange={(e) => setAttempts(e.target.value)}
                placeholder="optional"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="log-notes">Notiz (optional)</Label>
            <Textarea id="log-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Wird gespeichert…" : "Loggen"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function BoulderDetail() {
  const { boulderId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [logOpen, setLogOpen] = useState(false);

  const boulder = useQuery({ queryKey: ["boulder", boulderId], queryFn: () => api.getBoulder(boulderId) });
  const wallId = boulder.data?.wall_id ?? "";
  const wall = useQuery({ queryKey: ["wall", wallId], queryFn: () => api.getWall(wallId), enabled: !!wallId });
  const ascents = useQuery({ queryKey: ["ascents", boulderId], queryFn: () => api.listAscents(boulderId) });

  if (boulder.isLoading || wall.isLoading) return <Spinner />;
  const loadError = boulder.error ?? wall.error;
  if (loadError || !boulder.data || !wall.data) {
    return <p className="text-sm text-red-300">{errorMessage(loadError ?? "Boulder nicht gefunden.")}</p>;
  }
  const b = boulder.data;
  const w = wall.data;
  const own = b.created_by === user?.id;

  const remove = async () => {
    try {
      await api.deleteBoulder(b.id);
      await queryClient.invalidateQueries();
      toast.success("Boulder gelöscht.");
      navigate(`/wall/${w.id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const removeAscent = async (id: string) => {
    try {
      await api.deleteAscent(id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ascents", b.id] }),
        queryClient.invalidateQueries({ queryKey: ["my-ascents"] }),
        queryClient.invalidateQueries({ queryKey: ["boulders"] }),
      ]);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Link
        to={`/wall/${w.id}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" />
        {w.name}
      </Link>

      <div className="mt-2 flex items-start gap-3">
        <GradeBadge grade={b.grade} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-2xl font-bold leading-tight">{b.name}</h1>
          <p className="text-sm text-muted-foreground">
            von {b.creator_name} · {formatDate(b.created_at)}
          </p>
        </div>
        {own && (
          <div className="flex shrink-0 gap-2">
            <Button asChild variant="outline" size="icon" aria-label="Boulder bearbeiten">
              <Link to={`/boulder/${b.id}/edit`}>
                <Pencil className="h-4 w-4" />
              </Link>
            </Button>
            <ConfirmDelete
              title="Boulder löschen?"
              description="Der Boulder und alle zugehörigen Begehungen werden endgültig gelöscht."
              onConfirm={remove}
            >
              <Button variant="outline" size="icon" aria-label="Boulder löschen">
                <Trash2 className="h-4 w-4" />
              </Button>
            </ConfirmDelete>
          </div>
        )}
      </div>

      <WallCanvas imageUrl={w.image_url} width={w.width} height={w.height} holds={b.holds} className="mt-4 rounded-xl border" />
      <div className="mt-3">
        <Legend holds={b.holds} />
      </div>
      {b.description && <p className="mt-4 whitespace-pre-line text-sm">{b.description}</p>}

      <Button className="mt-5 w-full sm:w-auto" size="lg" onClick={() => setLogOpen(true)}>
        Begehung loggen
      </Button>

      <h2 className="mt-8 text-lg font-semibold">
        Begehungen <span className="tabular text-muted-foreground">{ascents.data?.length ?? ""}</span>
      </h2>
      {ascents.isLoading && <Spinner />}
      {ascents.data?.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">Noch niemand hat diesen Boulder geloggt. Hol dir die Erstbegehung!</p>
      )}
      <ul className="mt-3 divide-y rounded-xl border bg-card empty:hidden">
        {ascents.data?.map((a) => (
          <li key={a.id} className="flex items-start gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                <span className="font-medium">{a.user_name}</span>{" "}
                <span
                  className={cn(
                    "ml-1 rounded px-1.5 py-0.5 text-xs font-medium",
                    a.style === "flash" && "bg-yellow-400/15 text-yellow-300",
                    a.style === "top" && "bg-green-500/15 text-green-400",
                    a.style === "project" && "bg-secondary text-muted-foreground",
                  )}
                >
                  {STYLE_LABEL[a.style]}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {formatDate(a.climbed_at)}
                {a.attempts ? ` · ${a.attempts} ${a.attempts === 1 ? "Versuch" : "Versuche"}` : ""}
              </p>
              {a.notes && <p className="mt-1 whitespace-pre-line break-words text-sm">{a.notes}</p>}
            </div>
            {a.user_id === user?.id && (
              <button
                onClick={() => removeAscent(a.id)}
                aria-label="Eintrag löschen"
                className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>

      <LogDialog boulderId={b.id} open={logOpen} onOpenChange={setLogOpen} />
    </>
  );
}
