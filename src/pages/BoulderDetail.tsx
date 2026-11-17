import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type TouchEvent,
} from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Heart,
  Info,
  Minus,
  Moon,
  Pencil,
  Plus,
  Star,
  Sun,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { GRADES, errorMessage, formatDate, today } from "@/lib/holds";
import type { Ascent, AscentStyle, Boulder } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";
import { useLockScroll } from "@/hooks/useLockScroll";
import { navDirection } from "@/lib/navDirection";
import { firstTime, setDimWall, useDimWall } from "@/lib/prefs";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GradeText, KindTag, NoMatchIcon, Stars } from "@/components/BoulderMeta";
import ConfirmDelete from "@/components/ConfirmDelete";
import GlossaryLink from "@/components/Glossary";
import Legend, { ErrorNote, StyleTag } from "@/components/Legend";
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
const ICON_BUTTON =
  "flex h-11 w-11 items-center justify-center text-primary transition-opacity active:opacity-50";
const BAR_BUTTON =
  "glass flex h-12 w-12 items-center justify-center rounded-full";

/**
 * Attempts counted today, per boulder. Kept on the device, because iOS often reloads a home-screen app
 * while the phone lies locked on the mat between attempts.
 */
const ATTEMPTS_KEY = "spraylog-attempts";
const attemptCounts = {
  read(): Record<string, number> {
    try {
      const saved = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) ?? "null") as { day: string; counts: Record<string, number> } | null;
      return saved?.day === today() ? saved.counts : {};
    } catch {
      return {};
    }
  },
  get(id: string): number | undefined {
    return this.read()[id];
  },
  set(id: string, n: number) {
    const counts = { ...this.read() };
    if (n > 0) counts[id] = n;
    else delete counts[id];
    try {
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify({ day: today(), counts }));
    } catch {
      // storage unavailable: the count lasts until the app reloads
    }
  },
};

interface NavState {
  ids?: string[];
  dir?: "next" | "prev";
}

function LogDialog({
  boulderId,
  attempts: counted,
  open,
  onOpenChange,
  onLogged,
}: {
  boulderId: string;
  attempts: number;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onLogged: () => void;
}) {
  const queryClient = useQueryClient();
  const [style, setStyle] = useState<AscentStyle>("top");
  const [attempts, setAttempts] = useState("");
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [rating, setRating] = useState(0);
  const [suggested, setSuggested] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRating(0);
    setSuggested("");
    // Only a counted single attempt is a flash; an uncounted send must not default to one.
    setStyle(counted === 1 ? "flash" : "top");
    setAttempts(counted > 1 ? String(counted) : "");
    setDate(today());
    setNotes("");
  }, [open, counted]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.logAscent({
        boulder_id: boulderId,
        style,
        attempts: style === "flash" ? 1 : attempts ? Number(attempts) : null,
        notes: notes.trim(),
        rating: rating || null,
        suggested_grade: suggested || null,
        climbed_at: date,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ascents", boulderId] }),
        queryClient.invalidateQueries({ queryKey: ["my-ascents"] }),
        queryClient.invalidateQueries({ queryKey: ["boulders"] }),
        queryClient.invalidateQueries({ queryKey: ["boulder", boulderId] }),
      ]);
      toast.success(
        style === "project" ? "Versuch geloggt" : "Begehung geloggt",
      );
      onLogged();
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
          <DialogDescription>
            Der Eintrag landet in deinem Logbuch und ist für andere sichtbar.
          </DialogDescription>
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
            <div className={cn(ROW, "min-h-[48px] pr-2")}>
              <span className={ROW_LABEL}>Bewertung</span>
              <span className="flex" role="radiogroup" aria-label="Bewertung in Sternen">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={rating === n}
                    aria-label={`${n} ${n === 1 ? "Stern" : "Sterne"}`}
                    // Tapping the chosen star again clears the rating.
                    onClick={() => setRating(rating === n ? 0 : n)}
                    className="flex h-11 w-9 items-center justify-center active:opacity-60"
                  >
                    <Star className={cn("h-6 w-6", n <= rating ? "fill-[#FFCC00] text-[#FFCC00]" : "text-muted-foreground/50")} strokeWidth={1.8} />
                  </button>
                ))}
              </span>
            </div>
            <label className={ROW}>
              <span className={ROW_LABEL}>Dein Grad-Vorschlag</span>
              <span className="relative flex items-center text-primary">
                <select
                  aria-label="Grad-Vorschlag"
                  value={suggested}
                  onChange={(e) => setSuggested(e.target.value)}
                  className="native-select w-auto text-right text-primary"
                >
                  <option value="">Keiner</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <ChevronsUpDown className="pointer-events-none absolute right-3 h-4 w-4" />
              </span>
            </label>
          </div>
          <div className="ios-list">
            <Textarea
              aria-label="Kommentar"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Kommentar (optional)"
              maxLength={500}
              rows={3}
            />
          </div>
          <p className="footnote px-4">
            Schlagen mindestens drei Leute einen Grad vor, zeigt die App den mittleren Vorschlag an.
          </p>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Wird gespeichert…" : "Loggen"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DetailsSheet({
  boulder: b,
  open,
  onOpenChange,
  onDelete,
}: {
  boulder: Boulder;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Present when the viewer may delete this boulder. */
  onDelete?: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const ascents = useQuery({
    queryKey: ["ascents", b.id],
    queryFn: () => api.listAscents(b.id),
    enabled: open,
  });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ascents", b.id] }),
      queryClient.invalidateQueries({ queryKey: ["my-ascents"] }),
      queryClient.invalidateQueries({ queryKey: ["boulders"] }),
      queryClient.invalidateQueries({ queryKey: ["boulder", b.id] }),
    ]);

  /** Moderation by gym admins: clears what someone wrote, keeps their logbook entry. */
  const moderate = async (ascent: Ascent) => {
    try {
      await api.removeFeedback(ascent.id);
      await refresh();
      toast("Kommentar und Bewertung entfernt");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const removeAscent = async (ascent: Ascent) => {
    try {
      await api.deleteAscent(ascent.id);
      await refresh();
      toast("Eintrag gelöscht", {
        duration: 6000,
        action: {
          label: "Rückgängig",
          onClick: async () => {
            try {
              await api.logAscent({
                boulder_id: ascent.boulder_id,
                style: ascent.style,
                attempts: ascent.attempts,
                notes: ascent.notes,
                rating: ascent.rating,
                suggested_grade: ascent.suggested_grade,
                climbed_at: ascent.climbed_at,
              });
              await refresh();
            } catch (err) {
              toast.error(errorMessage(err));
            }
          },
        },
      });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{b.name}</DialogTitle>
          <DialogDescription>
            {[
              b.grade ?? "Projekt ohne Grad",
              b.grade_by_community && `gesetzt als ${b.set_grade ?? "Projekt"}`,
              `von ${b.creator_name}`,
              formatDate(b.created_at),
            ]
              .filter(Boolean)
              .join(" · ")}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl bg-card px-4 py-3">
          <p className="mb-3 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            <span className="tag bg-secondary text-foreground/80">
              {b.match_allowed ? "Matchen erlaubt" : "Kein Matchen"}
            </span>
            <KindTag kind={b.kind} />
          </p>
          <Legend holds={b.holds} />
          <GlossaryLink className="mt-1 flex h-9 items-center gap-1.5 text-[13px] text-primary active:opacity-60" />
          {b.description && (
            <p className="mt-3 whitespace-pre-line text-[15px]">
              {b.description}
            </p>
          )}
        </div>

        <div>
          <h3 className="section-label">
            Begehungen{ascents.data?.length ? ` (${ascents.data.length})` : ""}
          </h3>
          {ascents.isLoading && <Spinner className="py-6" />}
          {ascents.data?.length === 0 && (
            <p className="mt-1.5 rounded-xl bg-card px-4 py-3 text-[15px] text-muted-foreground">
              Noch niemand hat diesen Boulder geloggt. Hol dir die Erstbegehung!
            </p>
          )}
          {!!ascents.data?.length && (
            <ul className="ios-list mt-1.5">
              {ascents.data.map((a) => (
                <li
                  key={a.id}
                  className="flex items-start gap-3 py-2.5 pl-4 pr-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[17px]">
                      <span className="truncate">{a.user_name}</span>
                      <StyleTag style={a.style} />
                    </p>
                    <p className="text-[13px] text-muted-foreground">
                      {formatDate(a.climbed_at)}
                      {a.attempts
                        ? ` · ${a.attempts} ${a.attempts === 1 ? "Versuch" : "Versuche"}`
                        : ""}
                    </p>
                    {(a.rating || a.suggested_grade) && (
                      <p className="mt-1 flex items-center gap-2 text-[13px] text-muted-foreground">
                        {a.rating && <Stars value={a.rating} size={13} />}
                        {a.suggested_grade && <span>Vorschlag {a.suggested_grade}</span>}
                      </p>
                    )}
                    {a.notes && (
                      <p className="mt-1 whitespace-pre-line break-words text-[15px]">
                        {a.notes}
                      </p>
                    )}
                    {b.can_moderate && a.user_id !== user?.id && (a.notes || a.rating || a.suggested_grade) && (
                      <ConfirmDelete
                        title="Kommentar und Bewertung entfernen?"
                        description={`Von ${a.user_name}. Die Begehung selbst bleibt im Logbuch.`}
                        confirmLabel="Entfernen"
                        onConfirm={() => moderate(a)}
                      >
                        <button
                          type="button"
                          className="text-danger mt-1 flex h-9 items-center text-[13px] active:opacity-60"
                        >
                          Kommentar und Bewertung entfernen
                        </button>
                      </ConfirmDelete>
                    )}
                  </div>
                  {a.user_id === user?.id ? (
                    <button
                      onClick={() => removeAscent(a)}
                      aria-label="Eintrag löschen"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-secondary"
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
        </div>

        {onDelete && (
          <div className="ios-list">
            <ConfirmDelete
              title="Boulder löschen?"
              description="Der Boulder und alle zugehörigen Begehungen werden endgültig gelöscht."
              onConfirm={onDelete}
            >
              <button type="button" className="text-danger flex h-11 w-full items-center justify-center text-[17px] active:bg-secondary">
                Boulder löschen
              </button>
            </ConfirmDelete>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function BoulderDetail() {
  const { boulderId = "" } = useParams();
  const { user } = useAuth();
  const dimWall = useDimWall();
  const navigate = useNavigate();
  const location = useLocation();
  const nav = (location.state ?? {}) as NavState;
  const queryClient = useQueryClient();
  useLockScroll();
  const [sheet, setSheet] = useState<"log" | "save" | "details" | null>(null);
  const [attempts, setAttempts] = useState(
    () => attemptCounts.get(boulderId) ?? 0,
  );
  /** The swipe in progress: start point, locked axis, and the finger's latest position and speed. */
  const touch = useRef<{
    x: number;
    y: number;
    axis: "x" | "y" | null;
    dx: number;
    lastX: number;
    lastT: number;
    v: number;
  } | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const entered = navDirection(location.pathname);
  /** Bumped after a successful log to replay the send animation. */
  const [sends, setSends] = useState(0);
  const [tick, setTick] = useState<"up" | "down">("up");
  const [likePulse, setLikePulse] = useState(0);

  useEffect(() => {
    setAttempts(attemptCounts.get(boulderId) ?? 0);
    setSends(0);
    setLikePulse(0);
  }, [boulderId]);

  const boulder = useQuery({
    queryKey: ["boulder", boulderId],
    queryFn: async () => {
      const { boulder: fresh, wall: freshWall } =
        await api.getBoulderPage(boulderId);
      queryClient.setQueryData(["wall", freshWall.id], freshWall);
      return fresh;
    },
    // Show the boulder instantly from any list that already holds it.
    placeholderData: () =>
      [
        ...queryClient
          .getQueriesData<Boulder[]>({ queryKey: ["boulders"] })
          .flatMap(([, list]) => list ?? []),
        ...(queryClient.getQueryData<Boulder[]>(["likes"]) ?? []),
      ].find((x) => x.id === boulderId),
  });
  const wallId = boulder.data?.wall_id ?? "";
  const wall = useQuery({
    queryKey: ["wall", wallId],
    queryFn: () => api.getWall(wallId),
    enabled: !!wallId,
  });
  const siblings = useQuery({
    queryKey: ["boulders", wallId],
    queryFn: () => api.listBoulders(wallId),
    enabled: !!wallId && !nav.ids,
  });
  const mine = useQuery({
    queryKey: ["my-ascents"],
    queryFn: () => api.listMyAscents(),
  });

  const ids = nav.ids ?? siblings.data?.map((x) => x.id) ?? [];
  const index = ids.indexOf(boulderId);
  const prevId = index > 0 ? ids[index - 1] : undefined;
  const nextId = index >= 0 ? ids[index + 1] : undefined;

  // Shown once per device, so the swipe gesture is discoverable without a tutorial.
  const [swipeHint, setSwipeHint] = useState(false);
  const canSwipe = ids.length > 1 && index >= 0;
  useEffect(() => {
    if (!canSwipe || !window.matchMedia("(pointer: coarse)").matches || !firstTime("swipe")) return;
    setSwipeHint(true);
    const timer = window.setTimeout(() => setSwipeHint(false), 4500);
    return () => window.clearTimeout(timer);
  }, [canSwipe]);

  const go = useCallback(
    (dir: "next" | "prev") => {
      const id = dir === "next" ? nextId : prevId;
      setSwipeHint(false);
      if (id)
        navigate(`/boulder/${id}`, {
          replace: true,
          state: { ids: nav.ids, dir },
        });
    },
    [navigate, nextId, prevId, nav.ids],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet || (e.target as HTMLElement).closest("input, textarea, select"))
        return;
      if (e.key === "ArrowRight") go("next");
      if (e.key === "ArrowLeft") go("prev");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, sheet]);

  /** Moves the page with the finger; transforms only, so the swipe never waits on React. */
  const setOffset = (x: number, transition = "none") => {
    const el = pageRef.current;
    if (!el) return;
    el.style.transition = transition;
    el.style.transform = x ? `translate3d(${x}px,0,0)` : "";
  };
  const settle = () => setOffset(0, "transform 280ms cubic-bezier(0.2, 0.9, 0.3, 1)");

  const onTouchStart = (e: TouchEvent) => {
    const zoomed = (e.target as Element).closest('[data-zoomed="true"]');
    if (leaving.current || sheet || zoomed || e.touches.length !== 1 || !canSwipe) {
      if (touch.current?.axis === "x") settle();
      touch.current = null;
      return;
    }
    const { clientX: x, clientY: y } = e.touches[0];
    touch.current = { x, y, axis: null, dx: 0, lastX: x, lastT: performance.now(), v: 0 };
  };
  const onTouchMove = (e: TouchEvent) => {
    const s = touch.current;
    if (!s) return;
    if (e.touches.length !== 1) {
      // A second finger means a pinch: hand the gesture back to the photo.
      if (s.axis === "x") settle();
      touch.current = null;
      return;
    }
    const { clientX: x, clientY: y } = e.touches[0];
    const dx = x - s.x;
    const dy = y - s.y;
    if (!s.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
      if (s.axis === "x") setSwipeHint(false);
    }
    if (s.axis !== "x") return;
    const now = performance.now();
    s.v = (x - s.lastX) / Math.max(1, now - s.lastT);
    s.lastX = x;
    s.lastT = now;
    s.dx = dx;
    // Past the first or last boulder the page only gives a little, like a rubber band.
    setOffset((dx < 0 ? nextId : prevId) ? dx : dx * 0.25);
  };
  const onTouchEnd = () => {
    const s = touch.current;
    touch.current = null;
    if (!s || s.axis !== "x") return;
    const width = pageRef.current?.offsetWidth ?? window.innerWidth;
    const dir = s.dx < 0 ? "next" : "prev";
    // A flick counts only if the finger was still moving fast when it let go.
    const moving = performance.now() - s.lastT < 80;
    const fling = moving && Math.abs(s.v) > 0.5 && Math.sign(s.v) === Math.sign(s.dx);
    if (!(dir === "next" ? nextId : prevId) || !(Math.abs(s.dx) > width * 0.25 || fling)) {
      settle();
      return;
    }
    // Carry on at the finger's speed (at least a brisk pace), then the next boulder slides in.
    leaving.current = true;
    const speed = Math.max(Math.abs(s.v), 2.4);
    const duration = Math.round(Math.min(170, Math.max(90, (width - Math.abs(s.dx)) / speed)));
    setOffset(s.dx < 0 ? -width : width, `transform ${duration}ms cubic-bezier(0.3, 0.6, 0.6, 1)`);
    window.setTimeout(() => {
      leaving.current = false;
      go(dir);
    }, duration);
  };

  if (boulder.isLoading || (wall.isLoading && !wall.data))
    return <Spinner full />;
  const loadError = boulder.error ?? wall.error;
  if (loadError || !boulder.data || !wall.data) {
    return (
      <div className="p-4">
        <Link to="/" className="text-[17px] text-primary">
          Zu den Hallen
        </Link>
        <div className="mt-4">
          <ErrorNote>
            {errorMessage(loadError ?? "Boulder nicht gefunden.")}
          </ErrorNote>
        </div>
      </div>
    );
  }
  const b = boulder.data;
  const w = wall.data;
  const own = b.created_by === user?.id;
  const sent = !!mine.data?.some(
    (a) => a.boulder_id === b.id && a.style !== "project",
  );

  const count = (delta: number) => {
    const next = Math.max(0, attempts + delta);
    setTick(delta > 0 ? "up" : "down");
    attemptCounts.set(b.id, next);
    setAttempts(next);
  };

  const toggleLike = async () => {
    const liked = !b.liked;
    setLikePulse((n) => n + 1);
    queryClient.setQueryData(["boulder", b.id], {
      ...b,
      liked,
      like_count: b.like_count + (liked ? 1 : -1),
    });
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

  return (
    <div
      className="flex h-[100dvh] flex-col overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <header className="flex h-12 shrink-0 items-center px-1 pt-[var(--safe-top)] [box-sizing:content-box]">
        <Link
          to={`/wall/${w.id}`}
          aria-label={`Zurück zu ${w.name}`}
          className="glass ml-2 mr-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground"
        >
          <ChevronLeft className="-ml-0.5 h-6 w-6" strokeWidth={2.4} />
        </Link>
        {index >= 0 && ids.length > 1 && (
          <div className="flex items-center text-muted-foreground">
            <button
              onClick={() => go("prev")}
              disabled={!prevId}
              aria-label="Vorheriger Boulder"
              className="hidden h-9 w-8 items-center justify-center disabled:opacity-30 sm:flex"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <span className="tabular text-[13px]">
              {index + 1} / {ids.length}
            </span>
            <button
              onClick={() => go("next")}
              disabled={!nextId}
              aria-label="Nächster Boulder"
              className="hidden h-9 w-8 items-center justify-center disabled:opacity-30 sm:flex"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        )}
        <div className="glass ml-auto mr-3 flex items-center rounded-full px-1 active:!scale-100">
          <button
            onClick={() => setSheet("save")}
            aria-label="In Playlist sichern"
            className={ICON_BUTTON}
          >
            <Bookmark className="h-[22px] w-[22px]" />
          </button>
          <button
            onClick={() => setDimWall(!dimWall)}
            aria-pressed={dimWall}
            aria-label={dimWall ? "Wand hell zeigen, ohne Nummern" : "Wand abdunkeln und Nummern zeigen"}
            title={dimWall ? "Wand hell zeigen, ohne Nummern" : "Wand abdunkeln und Nummern zeigen"}
            className={ICON_BUTTON}
          >
            {dimWall ? <Moon className="h-[21px] w-[21px]" /> : <Sun className="h-[22px] w-[22px]" />}
          </button>
          {own && (
            <Link
              to={`/boulder/${b.id}/edit`}
              aria-label="Boulder bearbeiten"
              className={ICON_BUTTON}
            >
              <Pencil className="h-[21px] w-[21px]" />
            </Link>
          )}
        </div>
      </header>

      <div
        key={b.id}
        ref={pageRef}
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          nav.dir === "next" && "slide-from-right",
          nav.dir === "prev" && "slide-from-left",
          !nav.dir && entered === "push" && "nav-push",
          !nav.dir && entered === "pop" && "nav-pop",
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-4 pb-3 pt-1">
          <div className="shrink-0">
            <p className="flex h-9 items-center gap-2">
              <GradeText grade={b.grade} className="text-[34px]" />
              {!b.match_allowed && <NoMatchIcon className="text-muted-foreground" />}
            </p>
            <p className="tabular mt-1 text-[13px] text-muted-foreground">
              {b.ascent_count}{" "}
              {b.ascent_count === 1 ? "Begehung" : "Begehungen"}
            </p>
            {b.grade_by_community && (
              <p className="text-[11px] text-muted-foreground">
                Vorschlag aus {b.grade_vote_count} Logs
              </p>
            )}
          </div>
          <div className="min-w-0 text-right">
            <h1 className="line-clamp-2 break-words text-[22px] font-semibold leading-tight">
              {b.name}
            </h1>
            <p className="mt-1 flex items-center justify-end gap-1.5 text-[13px] text-muted-foreground">
              <Stars value={b.rating_avg} size={15} />
              {b.rating_count > 0 && <span className="tabular">({b.rating_count})</span>}
            </p>
            <p className="mt-0.5 flex items-center justify-end gap-2 text-[15px] text-muted-foreground">
              <KindTag kind={b.kind} />
              <span className="truncate">{b.creator_name}</span>
            </p>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          {swipeHint && (
            <p className="material nav-fade pointer-events-none absolute left-1/2 top-3 z-10 w-max max-w-[90%] -translate-x-1/2 rounded-full px-4 py-2 text-center text-[13px] font-medium shadow-lg">
              Wischen für den nächsten Boulder
            </p>
          )}
          <WallCanvas
            imageUrl={w.image_url}
            placeholderUrl={w.thumb_url}
            width={w.width}
            height={w.height}
            holds={b.holds}
            dim={dimWall}
            numbers={dimWall}
            fill
          />
        </div>
      </div>

      <footer className="pb-safe shrink-0">
        <p
          className="tabular pt-2 text-center text-[13px] text-muted-foreground"
          aria-live="polite"
        >
          <span
            key={attempts}
            className={cn(
              "rounded-font inline-block text-[17px] font-semibold text-foreground",
              `tick-${tick}`,
            )}
          >
            {attempts}
          </span>{" "}
          {attempts === 1 ? "Versuch" : "Versuche"}
        </p>
        <div className="mx-auto flex max-w-md items-center justify-between px-5 pb-3 pt-1">
          <button
            onClick={toggleLike}
            aria-pressed={b.liked}
            aria-label={b.liked ? "Gefällt mir entfernen" : "Gefällt mir"}
            className={cn(BAR_BUTTON, "relative")}
          >
            <Heart
              key={likePulse}
              className={cn("h-6 w-6", likePulse > 0 && b.liked && "heart-pop")}
              fill={b.liked ? "#FF3B30" : "none"}
              stroke={b.liked ? "#FF3B30" : "currentColor"}
              strokeWidth={2}
            />
            {b.like_count > 0 && (
              <span className="tabular absolute -right-1 -top-1 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[11px] font-bold text-white">
                {b.like_count}
              </span>
            )}
          </button>
          <button
            onClick={() => count(-1)}
            disabled={attempts === 0}
            aria-label="Versuch abziehen"
            className={BAR_BUTTON}
          >
            <Minus className="h-6 w-6" strokeWidth={2.4} />
          </button>
          <button
            onClick={() => setSheet("log")}
            aria-label="Begehung loggen"
            className={cn(
              "glass-prominent flex h-[68px] w-[68px] items-center justify-center rounded-full",
              sent && "[--tint:135_59%_45%]",
              sends > 0 && "send-burst",
            )}
          >
            <Check
              key={sends}
              className={cn("h-9 w-9", sends > 0 && "send-check")}
              strokeWidth={3}
            />
          </button>
          <button
            onClick={() => count(1)}
            aria-label="Versuch zählen"
            className={BAR_BUTTON}
          >
            <Plus className="h-6 w-6" strokeWidth={2.4} />
          </button>
          <button
            onClick={() => setSheet("details")}
            aria-label="Details und Begehungen"
            className={BAR_BUTTON}
          >
            <Info className="h-6 w-6" strokeWidth={2} />
          </button>
        </div>
      </footer>

      <LogDialog
        boulderId={b.id}
        attempts={attempts}
        open={sheet === "log"}
        onOpenChange={(o) => setSheet(o ? "log" : null)}
        onLogged={() => {
          count(-attempts);
          setSends((n) => n + 1);
        }}
      />
      <SaveSheet
        boulderId={b.id}
        open={sheet === "save"}
        onOpenChange={(o) => setSheet(o ? "save" : null)}
      />
      <DetailsSheet
        boulder={b}
        open={sheet === "details"}
        onOpenChange={(o) => setSheet(o ? "details" : null)}
        onDelete={own || b.can_moderate ? remove : undefined}
      />
    </div>
  );
}
