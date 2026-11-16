import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, ChevronLeft, ChevronRight, Heart, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage, formatDate, today } from "@/lib/holds";
import type { AscentStyle } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NavRow } from "@/components/AppLayout";
import ConfirmDelete from "@/components/ConfirmDelete";
import Legend, { ErrorNote, GradeBadge, StyleTag } from "@/components/Legend";
import SaveSheet from "@/components/SaveSheet";
import Segmented from "@/components/Segmented";
import Spinner from "@/components/Spinner";
import WallCanvas from "@/components/WallCanvas";

const STYLE_OPTIONS: { value: AscentStyle; label: string }[] = [
  { value: "flash", label: "Flash" },
  { value: "top", label: "Top" },
  { value: "project", label: "Projekt" },
];

const ROW = "flex items-center justify-between";
const ROW_LABEL = "shrink-0 pl-4 text-[17px]";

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
      toast.success(style === "project" ? "Versuch geloggt" : "Begehung geloggt");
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Begehung loggen</DialogTitle>
          <DialogDescription>Der Eintrag landet in deinem Logbuch und ist für andere sichtbar.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Segmented
            label="Art der Begehung"
            value={style}
            onChange={(v) => setStyle(v)}
            options={STYLE_OPTIONS}
          />
          <div className="ios-list">
            <label className={ROW}>
              <span className={ROW_LABEL}>Datum</span>
              <Input
                type="date"
                value={date}
                max={today()}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-auto text-right text-primary"
              />
            </label>
            <label className={ROW}>
              <span className={ROW_LABEL}>Versuche</span>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={999}
                value={style === "flash" ? "1" : attempts}
                disabled={style === "flash"}
                onChange={(e) => setAttempts(e.target.value)}
                placeholder="Optional"
                className="w-32 text-right"
              />
            </label>
          </div>
          <div className="ios-list">
            <Textarea
              aria-label="Notiz"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notiz (optional)"
              maxLength={500}
              rows={3}
            />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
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
  const [saveOpen, setSaveOpen] = useState(false);

  const boulder = useQuery({ queryKey: ["boulder", boulderId], queryFn: () => api.getBoulder(boulderId) });
  const wallId = boulder.data?.wall_id ?? "";
  const wall = useQuery({ queryKey: ["wall", wallId], queryFn: () => api.getWall(wallId), enabled: !!wallId });
  const ascents = useQuery({ queryKey: ["ascents", boulderId], queryFn: () => api.listAscents(boulderId) });
  const siblings = useQuery({ queryKey: ["boulders", wallId], queryFn: () => api.listBoulders(wallId), enabled: !!wallId });

  if (boulder.isLoading || wall.isLoading) return <Spinner />;
  const loadError = boulder.error ?? wall.error;
  if (loadError || !boulder.data || !wall.data) {
    return (
      <>
        <NavRow to="/" label="Hallen" />
        <ErrorNote>{errorMessage(loadError ?? "Boulder nicht gefunden.")}</ErrorNote>
      </>
    );
  }
  const b = boulder.data;
  const w = wall.data;
  const own = b.created_by === user?.id;
  const list = siblings.data ?? [];
  const index = list.findIndex((x) => x.id === b.id);
  const prev = index > 0 ? list[index - 1] : undefined;
  const next = index >= 0 ? list[index + 1] : undefined;

  const toggleLike = async () => {
    const liked = !b.liked;
    queryClient.setQueryData(["boulder", b.id], { ...b, liked, like_count: b.like_count + (liked ? 1 : -1) });
    try {
      await api.setLiked(b.id, liked);
      queryClient.invalidateQueries({ queryKey: ["boulders"] });
      queryClient.invalidateQueries({ queryKey: ["likes"] });
    } catch (err) {
      queryClient.setQueryData(["boulder", b.id], b);
      toast.error(errorMessage(err));
    }
  };

  const remove = async () => {
    try {
      await api.deleteBoulder(b.id);
      await queryClient.invalidateQueries();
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
      <NavRow to={`/wall/${w.id}`} label={w.name}>
        {own && (
          <Button asChild variant="outline" size="icon" aria-label="Boulder bearbeiten">
            <Link to={`/boulder/${b.id}/edit`}>
              <Pencil />
            </Link>
          </Button>
        )}
        {(own || user?.is_admin) && (
          <>
            <ConfirmDelete
              title="Boulder löschen?"
              description="Der Boulder und alle zugehörigen Begehungen werden endgültig gelöscht."
              onConfirm={remove}
            >
              <Button variant="outline" size="icon" aria-label="Boulder löschen">
                <Trash2 />
              </Button>
            </ConfirmDelete>
          </>
        )}
      </NavRow>

      <div className="mt-1 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="title-large break-words">{b.name}</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">
            von {b.creator_name} · {formatDate(b.created_at)}
          </p>
        </div>
        <GradeBadge grade={b.grade} className="mt-1 h-11 min-w-[3.4rem] rounded-xl text-[19px]" />
      </div>

      <WallCanvas imageUrl={w.image_url} width={w.width} height={w.height} holds={b.holds} className="mt-4 rounded-2xl" />

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          aria-pressed={b.liked}
          aria-label={b.liked ? "Gefällt mir entfernen" : "Gefällt mir"}
          onClick={toggleLike}
          className="flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-[15px] font-medium active:opacity-60"
        >
          <Heart className="h-[18px] w-[18px]" fill={b.liked ? "#FF3B30" : "none"} stroke={b.liked ? "#FF3B30" : "currentColor"} />
          <span className="tabular">{b.like_count}</span>
        </button>
        <button
          type="button"
          onClick={() => setSaveOpen(true)}
          className="flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-[15px] font-medium active:opacity-60"
        >
          <Bookmark className="h-[18px] w-[18px]" />
          Sichern
        </button>
        {list.length > 1 && index >= 0 && (
          <div className="ml-auto flex items-center rounded-full bg-card">
            <Link
              to={prev ? `/boulder/${prev.id}` : "#"}
              replace
              aria-label="Vorheriger Boulder"
              aria-disabled={!prev}
              className={cn("flex h-9 w-10 items-center justify-center active:opacity-60", !prev && "pointer-events-none opacity-30")}
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={2.4} />
            </Link>
            <span className="tabular text-[13px] text-muted-foreground">
              {index + 1} / {list.length}
            </span>
            <Link
              to={next ? `/boulder/${next.id}` : "#"}
              replace
              aria-label="Nächster Boulder"
              aria-disabled={!next}
              className={cn("flex h-9 w-10 items-center justify-center active:opacity-60", !next && "pointer-events-none opacity-30")}
            >
              <ChevronRight className="h-5 w-5" strokeWidth={2.4} />
            </Link>
          </div>
        )}
      </div>
      <div className="mt-3">
        <Legend holds={b.holds} />
      </div>
      {b.description && <p className="mt-4 whitespace-pre-line rounded-xl bg-card px-4 py-3 text-[15px]">{b.description}</p>}

      <Button className="mt-5 w-full sm:w-auto" size="lg" onClick={() => setLogOpen(true)}>
        Begehung loggen
      </Button>

      <h2 className="section-label mt-8">
        Begehungen{ascents.data?.length ? ` (${ascents.data.length})` : ""}
      </h2>
      {ascents.isLoading && <Spinner />}
      {ascents.data?.length === 0 && (
        <p className="mt-1.5 rounded-xl bg-card px-4 py-3 text-[15px] text-muted-foreground">
          Noch niemand hat diesen Boulder geloggt. Hol dir die Erstbegehung!
        </p>
      )}
      {!!ascents.data?.length && (
        <ul className="ios-list mt-1.5">
          {ascents.data.map((a) => (
            <li key={a.id} className="flex items-start gap-3 py-2.5 pl-4 pr-2">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-[17px]">
                  <span className="truncate">{a.user_name}</span>
                  <StyleTag style={a.style} />
                </p>
                <p className="text-[13px] text-muted-foreground">
                  {formatDate(a.climbed_at)}
                  {a.attempts ? ` · ${a.attempts} ${a.attempts === 1 ? "Versuch" : "Versuche"}` : ""}
                </p>
                {a.notes && <p className="mt-1 whitespace-pre-line break-words text-[15px]">{a.notes}</p>}
              </div>
              {a.user_id === user?.id ? (
                <button
                  onClick={() => removeAscent(a.id)}
                  aria-label="Eintrag löschen"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-secondary"
                >
                  <Trash2 className="h-[18px] w-[18px]" />
                </button>
              ) : (
                <span className="w-2" />
              )}
            </li>
          ))}
        </ul>
      )}

      <LogDialog boulderId={b.id} open={logOpen} onOpenChange={setLogOpen} />
      <SaveSheet boulderId={b.id} open={saveOpen} onOpenChange={setSaveOpen} />
    </>
  );
}
