import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ChevronRight, ChevronsUpDown, Heart, Pencil, Plus, Search, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { GRADES, KINDS, errorMessage, gradeIndex } from "@/lib/holds";
import { rememberWall } from "@/lib/prefs";
import GlossaryLink from "@/components/Glossary";
import type { Boulder, BoulderKind } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { GradeText, KindTag, NoMatchIcon, Stars } from "@/components/BoulderMeta";
import EditSheet from "@/components/EditSheet";
import { ErrorNote } from "@/components/Legend";
import Segmented from "@/components/Segmented";
import Spinner from "@/components/Spinner";

type Sort = "new" | "ascents" | "rating";

interface Filter {
  from: string;
  to: string;
  kinds: BoulderKind[];
  sort: Sort;
  onlyProjects: boolean;
  hideSent: boolean;
  onlyLiked: boolean;
  onlyMine: boolean;
  onlyUnclimbed: boolean;
}

const NO_FILTER: Filter = {
  from: GRADES[0],
  to: GRADES[GRADES.length - 1],
  kinds: [],
  sort: "new",
  onlyProjects: false,
  hideSent: false,
  onlyLiked: false,
  onlyMine: false,
  onlyUnclimbed: false,
};

const SORTS: { value: Sort; label: string }[] = [
  { value: "new", label: "Neueste" },
  { value: "ascents", label: "Begehungen" },
  { value: "rating", label: "Bewertung" },
];

type Toggle = "onlyProjects" | "hideSent" | "onlyLiked" | "onlyMine" | "onlyUnclimbed";
const TOGGLES: { key: Toggle; label: string }[] = [
  { key: "onlyProjects", label: "Nur Projekte (ohne Grad)" },
  { key: "hideSent", label: "Geschaffte ausblenden" },
  { key: "onlyLiked", label: "Nur „Gefällt mir“" },
  { key: "onlyMine", label: "Nur meine Boulder" },
  { key: "onlyUnclimbed", label: "Nur ohne Begehung" },
];

const gradeLimited = (f: Filter) => f.from !== NO_FILTER.from || f.to !== NO_FILTER.to;
/** Number of active restrictions; the sort order is a view setting, not a filter. */
const activeCount = (f: Filter) => (gradeLimited(f) ? 1 : 0) + (f.kinds.length ? 1 : 0) + TOGGLES.filter((t) => f[t.key]).length;

function loadFilter(wallId: string): Filter {
  try {
    return { ...NO_FILTER, ...JSON.parse(sessionStorage.getItem(`filter:${wallId}`) ?? "{}") };
  } catch {
    return NO_FILTER;
  }
}

function GradeSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between">
      <span className="shrink-0 pl-4 text-[17px]">{label}</span>
      <span className="relative flex items-center text-primary">
        <select aria-label={`Grad ${label.toLowerCase()}`} value={value} onChange={(e) => onChange(e.target.value)} className="native-select w-auto text-right text-primary">
          {GRADES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <ChevronsUpDown className="pointer-events-none absolute right-3 h-4 w-4" />
      </span>
    </label>
  );
}

function FilterSheet({
  open,
  onOpenChange,
  filter,
  onChange,
  matches,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  filter: Filter;
  onChange: (f: Filter) => void;
  matches: number;
}) {
  const setFrom = (from: string) => onChange({ ...filter, from, to: gradeIndex(filter.to) < gradeIndex(from) ? from : filter.to });
  const setTo = (to: string) => onChange({ ...filter, to, from: gradeIndex(filter.from) > gradeIndex(to) ? to : filter.from });
  const toggleKind = (kind: BoulderKind) =>
    onChange({ ...filter, kinds: filter.kinds.includes(kind) ? filter.kinds.filter((k) => k !== kind) : [...filter.kinds, kind] });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Filter und Sortierung</DialogTitle>
          <DialogDescription>
            Grenze die Liste ein und lege die Reihenfolge fest.{" "}
            <GlossaryLink className="inline-flex items-center gap-1 align-baseline text-primary active:opacity-60" />
          </DialogDescription>
        </DialogHeader>

        <div>
          <h3 className="section-label">Sortieren nach</h3>
          <Segmented label="Sortierung" className="mt-1.5" value={filter.sort} onChange={(sort) => onChange({ ...filter, sort })} options={SORTS} />
        </div>

        <div>
          <h3 className="section-label">Grad (Fb)</h3>
          <div className="ios-list mt-1.5">
            <GradeSelect label="Von" value={filter.from} onChange={setFrom} />
            <GradeSelect label="Bis" value={filter.to} onChange={setTo} />
          </div>
        </div>

        <div>
          <h3 className="section-label">Art</h3>
          <div className="mt-1.5 grid grid-cols-3 gap-2" role="group" aria-label="Boulder-Art">
            {KINDS.map(({ value, label }) => {
              const on = filter.kinds.includes(value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleKind(value)}
                  className={cn("h-11 rounded-xl text-[15px] font-medium active:opacity-60", on ? "bg-primary text-primary-foreground" : "bg-card text-foreground")}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ios-list">
          {TOGGLES.map(({ key, label }) => (
            <label key={key} className="relative flex min-h-[48px] cursor-pointer items-center justify-between gap-3 px-4">
              <span className="text-[17px]">{label}</span>
              <Switch checked={filter[key]} onCheckedChange={(v) => onChange({ ...filter, [key]: v })} />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-[auto_1fr] gap-3">
          <Button type="button" variant="outline" size="lg" className="px-4" disabled={activeCount(filter) === 0} onClick={() => onChange({ ...NO_FILTER, sort: filter.sort })}>
            Zurücksetzen
          </Button>
          <Button type="button" size="lg" className="min-w-0 px-3" onClick={() => onOpenChange(false)}>
            {matches} Boulder anzeigen
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ClimbRow({ boulder: b, sent, ids }: { boulder: Boulder; sent: boolean; ids: string[] }) {
  return (
    <li className="border-b border-border/60 last:border-b-0">
      <Link to={`/boulder/${b.id}`} state={{ ids }} className="-mx-4 flex items-start gap-4 px-4 py-3.5 active:bg-secondary sm:mx-0 sm:rounded-xl">
        <div className="w-[7.25rem] shrink-0">
          <p className="flex h-7 items-center gap-1.5">
            <GradeText grade={b.grade} className="text-[26px]" />
            {!b.match_allowed && <NoMatchIcon className="text-muted-foreground" />}
            {sent && (
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#34C759] text-white" title="Von dir geklettert">
                <Check className="h-3 w-3" strokeWidth={4} aria-label="Von dir geklettert" />
              </span>
            )}
          </p>
          <Stars value={b.rating_avg} className="mt-1.5" />
          <p className="tabular mt-1 text-[13px] text-muted-foreground">
            {b.ascent_count} {b.ascent_count === 1 ? "Begehung" : "Begehungen"}
          </p>
        </div>
        <div className="min-w-0 flex-1 text-right">
          <p className="truncate text-[20px] font-semibold leading-7">{b.name}</p>
          <p className="mt-0.5 truncate text-[15px] text-muted-foreground">{b.creator_name}</p>
          {(b.kind || b.like_count > 0) && (
            <p className="mt-1 flex items-center justify-end gap-2 text-[13px] text-muted-foreground">
              {b.like_count > 0 && (
                <span className="tabular flex items-center gap-0.5">
                  <Heart className="h-3.5 w-3.5" fill={b.liked ? "#FF3B30" : "none"} stroke={b.liked ? "#FF3B30" : "currentColor"} />
                  {b.like_count}
                </span>
              )}
              <KindTag kind={b.kind} />
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}

export default function WallDetail() {
  const { wallId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [sheet, setSheet] = useState<"filter" | "edit" | null>(null);
  const [filter, setFilter] = useState<Filter>(() => loadFilter(wallId));

  useEffect(() => setFilter(loadFilter(wallId)), [wallId]);
  useEffect(() => {
    sessionStorage.setItem(`filter:${wallId}`, JSON.stringify(filter));
  }, [wallId, filter]);

  const wall = useQuery({ queryKey: ["wall", wallId], queryFn: () => api.getWall(wallId), retry: false });
  const boulders = useQuery({ queryKey: ["boulders", wallId], queryFn: () => api.listBoulders(wallId) });
  const mine = useQuery({ queryKey: ["my-ascents"], queryFn: () => api.listMyAscents() });

  // Open the app on this wall next time, and warm the photo for the boulder view.
  const imageUrl = wall.data?.image_url;
  useEffect(() => {
    if (!imageUrl) return;
    rememberWall(wallId);
    new Image().src = imageUrl;
  }, [imageUrl, wallId]);

  // A wall that no longer exists must not trap the app on an error page.
  useEffect(() => {
    if (wall.error && !wall.data) rememberWall(null);
  }, [wall.error, wall.data]);

  const sent = useMemo(() => new Set(mine.data?.filter((a) => a.style !== "project").map((a) => a.boulder_id)), [mine.data]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const lo = gradeIndex(filter.from);
    const hi = gradeIndex(filter.to);
    const limited = gradeLimited(filter);
    const items = (boulders.data ?? []).filter((b) => {
      if (filter.onlyProjects ? b.grade !== null : limited && (b.grade === null || gradeIndex(b.grade) < lo || gradeIndex(b.grade) > hi)) return false;
      if (filter.kinds.length && !(b.kind && filter.kinds.includes(b.kind))) return false;
      if (filter.hideSent && sent.has(b.id)) return false;
      if (filter.onlyLiked && !b.liked) return false;
      if (filter.onlyMine && b.created_by !== user?.id) return false;
      if (filter.onlyUnclimbed && b.ascent_count > 0) return false;
      return !q || b.name.toLowerCase().includes(q) || b.creator_name.toLowerCase().includes(q) || b.grade?.toLowerCase() === q;
    });
    // The server delivers newest first; the other orders keep that as the tie-breaker.
    if (filter.sort === "ascents") items.sort((a, b) => b.ascent_count - a.ascent_count);
    if (filter.sort === "rating") items.sort((a, b) => (b.rating_avg ?? 0) - (a.rating_avg ?? 0) || b.rating_count - a.rating_count);
    return items;
  }, [boulders.data, search, filter, sent, user?.id]);
  const ids = useMemo(() => list.map((b) => b.id), [list]);

  if (wall.isLoading) return <Spinner />;
  if (wall.error || !wall.data) {
    return (
      <>
        <h1 className="title-large">Boulder</h1>
        <div className="mt-5">
          <ErrorNote>{errorMessage(wall.error ?? "Wand nicht gefunden.")}</ErrorNote>
        </div>
        <Button asChild className="mt-4">
          <Link to="/">Zur Übersicht</Link>
        </Button>
      </>
    );
  }
  const w = wall.data;
  const total = boulders.data?.length ?? 0;
  const filters = activeCount(filter);

  const remove = async () => {
    try {
      await api.deleteWall(w.id);
      rememberWall(null);
      await queryClient.invalidateQueries();
      navigate(`/gym/${w.gym_id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={() => navigate("/switch", { state: { gymId: w.gym_id, wallId: w.id, from: `/wall/${w.id}` } })}
                    aria-label={`${w.name}, ${w.gym_name}. Halle oder Wand wechseln`}
          className="min-w-0 flex-1 text-left active:opacity-60"
        >
          <span className="flex items-center gap-1.5">
            <span className="title-large truncate">{w.name}</span>
            <ChevronDown className="mt-1 h-6 w-6 shrink-0 text-muted-foreground" strokeWidth={2.6} />
          </span>
          <span className="mt-0.5 block truncate text-[15px] text-muted-foreground">
            {[w.gym_name, w.gym_location].filter(Boolean).join(" · ")}
          </span>
        </button>
        {w.can_manage && (
          <Button variant="outline" size="icon" aria-label="Wand und Halle bearbeiten" onClick={() => setSheet("edit")} className="mt-0.5 shrink-0">
            <Pencil />
          </Button>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-full bg-secondary px-3.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, Erbauer oder Grad"
            aria-label="Boulder suchen"
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
          />
        </label>
        <button
          type="button"
          onClick={() => setSheet("filter")}
          aria-label={filters ? `Filter und Sortierung, ${filters} aktiv` : "Filter und Sortierung"}
          className={cn("relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full", filters ? "glass-prominent" : "glass text-foreground")}
        >
          <SlidersHorizontal className="h-5 w-5" />
          {filters > 0 && (
            <span className="tabular absolute -right-1.5 -top-1.5 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[11px] font-bold text-white ring-2 ring-background">
              {filters}
            </span>
          )}
        </button>
      </div>

      {boulders.isLoading && <Spinner />}
      {boulders.data && total === 0 && (
        <div className="mt-14 flex flex-col items-center px-6 text-center">
          <h2 className="text-[22px] font-bold">Noch kein Boulder</h2>
          <p className="mt-1 max-w-[18rem] text-[15px] text-muted-foreground">
            Definiere den ersten Boulder an dieser Wand: Tippe unten rechts auf das Plus.
          </p>
        </div>
      )}

      {total > 0 && list.length === 0 && (
        <div className="mt-12 text-center">
          <p className="text-[17px] font-semibold">Keine Treffer</p>
          <p className="mt-1 text-[15px] text-muted-foreground">Kein Boulder passt zu Suche und Filter.</p>
          {filters > 0 && (
            <Button variant="ghost" className="mt-2" onClick={() => setFilter({ ...NO_FILTER, sort: filter.sort })}>
              Filter zurücksetzen
            </Button>
          )}
        </div>
      )}

      {list.length > 0 && (
        <>
          <p className="tabular mt-4 text-[13px] text-muted-foreground">
            {list.length === total ? `${total} Boulder` : `${list.length} von ${total} Bouldern`}
            {filter.sort !== "new" && ` · nach ${filter.sort === "ascents" ? "Begehungen" : "Bewertung"}`}
          </p>
          <ul className="mt-1">
            {list.map((b) => (
              <ClimbRow key={b.id} boulder={b} sent={sent.has(b.id)} ids={ids} />
            ))}
          </ul>
        </>
      )}

      {
        // Portalled so the page's entrance transform does not shift this fixed button.
        createPortal(
          <Link
            to={`/wall/${w.id}/new`}
            aria-label="Neuer Boulder"
            className="glass-prominent fixed bottom-[calc(env(safe-area-inset-bottom)+66px)] right-4 z-20 flex h-14 w-14 items-center justify-center rounded-full sm:bottom-6 sm:right-6"
          >
            <Plus className="h-7 w-7" strokeWidth={2.6} />
          </Link>,
          document.body,
        )
      }

      <FilterSheet open={sheet === "filter"} onOpenChange={(o) => setSheet(o ? "filter" : null)} filter={filter} onChange={setFilter} matches={list.length} />
      {w.can_manage && (
        <EditSheet
          title="Wand und Halle bearbeiten"
          description="Fotos und Boulder bleiben unverändert."
          fields={[
            { key: "wall", label: "Name der Wand", placeholder: "Name der Wand", required: true },
            { key: "gym", label: "Name der Halle", placeholder: "Name der Halle", required: true },
            { key: "location", label: "Ort der Halle", placeholder: "Ort der Halle (optional)" },
          ]}
          values={{ wall: w.name, gym: w.gym_name, location: w.gym_location }}
          open={sheet === "edit"}
          onOpenChange={(o) => setSheet(o ? "edit" : null)}
          onSave={async (v) => {
            await Promise.all([api.renameWall(w.id, v.wall), api.updateGym(w.gym_id, { name: v.gym, location: v.location })]);
            await queryClient.invalidateQueries();
          }}
          danger={{
            label: "Wand löschen",
            title: "Wand löschen?",
            description: "Das Foto, alle Boulder dieser Wand und deren Begehungen werden endgültig gelöscht.",
            onConfirm: remove,
          }}
        >
          <Link to={`/wall/${w.id}/shapes`} className="ios-list flex min-h-[48px] items-center gap-3 px-4 active:opacity-60">
            <span className="min-w-0 flex-1">
              <span className="block text-[17px]">Griff-Umrisse bearbeiten</span>
              <span className="tabular block text-[13px] text-muted-foreground">
                {w.shape_count} {w.shape_count === 1 ? "Umriss" : "Umrisse"} auf dem Foto
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
          </Link>
        </EditSheet>
      )}
    </>
  );
}
