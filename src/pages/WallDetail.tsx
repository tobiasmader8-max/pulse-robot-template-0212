import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronsUpDown,
  Heart,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { GRADES, errorMessage, gradeIndex } from "@/lib/holds";
import type { Boulder } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { NavRow } from "@/components/AppLayout";
import ConfirmDelete from "@/components/ConfirmDelete";
import EditSheet from "@/components/EditSheet";
import { ErrorNote } from "@/components/Legend";
import Spinner from "@/components/Spinner";

interface Filter {
  from: string;
  to: string;
  hideSent: boolean;
  onlyLiked: boolean;
  onlyMine: boolean;
  onlyUnclimbed: boolean;
}

const NO_FILTER: Filter = {
  from: GRADES[0],
  to: GRADES[GRADES.length - 1],
  hideSent: false,
  onlyLiked: false,
  onlyMine: false,
  onlyUnclimbed: false,
};

const TOGGLES: { key: keyof Omit<Filter, "from" | "to">; label: string }[] = [
  { key: "hideSent", label: "Geschaffte ausblenden" },
  { key: "onlyLiked", label: "Nur „Gefällt mir“" },
  { key: "onlyMine", label: "Nur meine Boulder" },
  { key: "onlyUnclimbed", label: "Nur ohne Begehung" },
];

const activeCount = (f: Filter) =>
  (f.from !== NO_FILTER.from || f.to !== NO_FILTER.to ? 1 : 0) +
  TOGGLES.filter((t) => f[t.key]).length;

function loadFilter(wallId: string): Filter {
  try {
    return {
      ...NO_FILTER,
      ...JSON.parse(sessionStorage.getItem(`filter:${wallId}`) ?? "{}"),
    };
  } catch {
    return NO_FILTER;
  }
}

function GradeSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between">
      <span className="shrink-0 pl-4 text-[17px]">{label}</span>
      <span className="relative flex items-center text-primary">
        <select
          aria-label={`Grad ${label.toLowerCase()}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="native-select w-auto text-right text-primary"
        >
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
  const setFrom = (from: string) =>
    onChange({
      ...filter,
      from,
      to: gradeIndex(filter.to) < gradeIndex(from) ? from : filter.to,
    });
  const setTo = (to: string) =>
    onChange({
      ...filter,
      to,
      from: gradeIndex(filter.from) > gradeIndex(to) ? to : filter.from,
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Filter</DialogTitle>
          <DialogDescription>
            Grenze die Liste nach Schwierigkeit und Status ein.
          </DialogDescription>
        </DialogHeader>

        <div>
          <h3 className="section-label">Grad (Fb)</h3>
          <div className="ios-list mt-1.5">
            <GradeSelect label="Von" value={filter.from} onChange={setFrom} />
            <GradeSelect label="Bis" value={filter.to} onChange={setTo} />
          </div>
        </div>

        <div className="ios-list">
          {TOGGLES.map(({ key, label }) => (
            <label
              key={key}
              className="relative flex min-h-[48px] cursor-pointer items-center justify-between gap-3 px-4"
            >
              <span className="text-[17px]">{label}</span>
              <Switch
                checked={filter[key]}
                onCheckedChange={(v) => onChange({ ...filter, [key]: v })}
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-[auto_1fr] gap-3">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="px-4"
            disabled={activeCount(filter) === 0}
            onClick={() => onChange(NO_FILTER)}
          >
            Zurücksetzen
          </Button>
          <Button
            type="button"
            size="lg"
            className="min-w-0 px-3"
            onClick={() => onOpenChange(false)}
          >
            {matches} Boulder anzeigen
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ClimbRow({
  boulder: b,
  sent,
  ids,
}: {
  boulder: Boulder;
  sent: boolean;
  ids: string[];
}) {
  return (
    <li className="border-b border-border/60 last:border-b-0">
      <Link
        to={`/boulder/${b.id}`}
        state={{ ids }}
        className="-mx-4 flex items-center gap-4 px-4 py-3 active:bg-secondary sm:mx-0 sm:rounded-xl"
      >
        <div className="w-[6.5rem] shrink-0">
          <p className="flex items-center gap-1.5">
            <span className="rounded-font tabular text-[24px] font-bold leading-none">
              {b.grade}
            </span>
            {sent && (
              <span
                className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#34C759] text-white"
                title="Von dir geklettert"
              >
                <Check
                  className="h-3 w-3"
                  strokeWidth={4}
                  aria-label="Von dir geklettert"
                />
              </span>
            )}
          </p>
          <p className="tabular mt-1.5 flex items-center gap-2 text-[13px] text-muted-foreground">
            {b.ascent_count} {b.ascent_count === 1 ? "Begehung" : "Begehungen"}
          </p>
        </div>
        <div className="min-w-0 flex-1 text-right">
          <p className="truncate text-[17px] font-semibold">{b.name}</p>
          <p className="flex items-center justify-end gap-2 text-[15px] text-muted-foreground">
            {b.like_count > 0 && (
              <span className="tabular flex shrink-0 items-center gap-0.5 text-[13px]">
                <Heart
                  className="h-3.5 w-3.5"
                  fill={b.liked ? "#FF3B30" : "none"}
                  stroke={b.liked ? "#FF3B30" : "currentColor"}
                />
                {b.like_count}
              </span>
            )}
            <span className="truncate">{b.creator_name}</span>
          </p>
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
  const [filterOpen, setFilterOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>(() => loadFilter(wallId));

  useEffect(() => {
    sessionStorage.setItem(`filter:${wallId}`, JSON.stringify(filter));
  }, [wallId, filter]);

  const wall = useQuery({
    queryKey: ["wall", wallId],
    queryFn: () => api.getWall(wallId),
  });
  const boulders = useQuery({
    queryKey: ["boulders", wallId],
    queryFn: () => api.listBoulders(wallId),
  });
  const mine = useQuery({
    queryKey: ["my-ascents"],
    queryFn: () => api.listMyAscents(),
  });

  // Warm the browser cache with the wall photo before a boulder is opened.
  const imageUrl = wall.data?.image_url;
  useEffect(() => {
    if (imageUrl) new Image().src = imageUrl;
  }, [imageUrl]);

  const sent = useMemo(
    () =>
      new Set(
        mine.data
          ?.filter((a) => a.style !== "project")
          .map((a) => a.boulder_id),
      ),
    [mine.data],
  );

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const lo = gradeIndex(filter.from);
    const hi = gradeIndex(filter.to);
    return (boulders.data ?? []).filter((b) => {
      const g = gradeIndex(b.grade);
      if (g < lo || g > hi) return false;
      if (filter.hideSent && sent.has(b.id)) return false;
      if (filter.onlyLiked && !b.liked) return false;
      if (filter.onlyMine && b.created_by !== user?.id) return false;
      if (filter.onlyUnclimbed && b.ascent_count > 0) return false;
      return (
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.creator_name.toLowerCase().includes(q) ||
        b.grade.toLowerCase() === q
      );
    });
  }, [boulders.data, search, filter, sent, user?.id]);
  const ids = useMemo(() => list.map((b) => b.id), [list]);

  if (wall.isLoading) return <Spinner />;
  if (wall.error || !wall.data) {
    return (
      <>
        <NavRow to="/" label="Hallen" />
        <ErrorNote>
          {errorMessage(wall.error ?? "Wand nicht gefunden.")}
        </ErrorNote>
      </>
    );
  }
  const w = wall.data;
  const total = boulders.data?.length ?? 0;
  const filters = activeCount(filter);

  const remove = async () => {
    try {
      await api.deleteWall(w.id);
      await queryClient.invalidateQueries();
      navigate(`/gym/${w.gym_id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <NavRow to={`/gym/${w.gym_id}`} label={w.gym_name}>
        {user?.is_admin && (
          <Button
            variant="outline"
            size="icon"
            aria-label="Wand bearbeiten"
            onClick={() => setEditOpen(true)}
          >
            <Pencil />
          </Button>
        )}
        {(w.created_by === user?.id || user?.is_admin) && (
          <ConfirmDelete
            title="Wand löschen?"
            description="Das Foto, alle Boulder dieser Wand und deren Begehungen werden endgültig gelöscht."
            onConfirm={remove}
          >
            <Button variant="outline" size="icon" aria-label="Wand löschen">
              <Trash2 />
            </Button>
          </ConfirmDelete>
        )}
        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link to={`/wall/${w.id}/new`}>
            <Plus strokeWidth={2.6} />
            Neuer Boulder
          </Link>
        </Button>
      </NavRow>

      <h1 className="title-large mt-1 break-words">{w.name}</h1>

      <div className="mt-4 flex gap-2">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-1.5 rounded-full bg-secondary px-3.5">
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
          onClick={() => setFilterOpen(true)}
          aria-label={filters ? `Filter, ${filters} aktiv` : "Filter"}
          className={cn(
            "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
            filters ? "glass-prominent" : "glass text-foreground",
          )}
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
            Definiere den ersten Boulder an dieser Wand und markiere die Griffe
            auf dem Foto.
          </p>
          <Button asChild className="mt-6">
            <Link to={`/wall/${w.id}/new`}>Ersten Boulder erstellen</Link>
          </Button>
        </div>
      )}

      {total > 0 && list.length === 0 && (
        <div className="mt-12 text-center">
          <p className="text-[17px] font-semibold">Keine Treffer</p>
          <p className="mt-1 text-[15px] text-muted-foreground">
            Kein Boulder passt zu Suche und Filter.
          </p>
          {filters > 0 && (
            <Button
              variant="ghost"
              className="mt-2"
              onClick={() => setFilter(NO_FILTER)}
            >
              Filter zurücksetzen
            </Button>
          )}
        </div>
      )}

      {list.length > 0 && (
        <>
          <p className="tabular mt-4 text-[13px] text-muted-foreground">
            {list.length === total
              ? `${total} Boulder`
              : `${list.length} von ${total} Bouldern`}
          </p>
          <ul className="mt-1">
            {list.map((b) => (
              <ClimbRow
                key={b.id}
                boulder={b}
                sent={sent.has(b.id)}
                ids={ids}
              />
            ))}
          </ul>
        </>
      )}

      {total > 0 &&
        // Portalled so the page's entrance transform does not shift this fixed button.
        createPortal(
          <Link
            to={`/wall/${w.id}/new`}
            className="glass-prominent fixed bottom-[calc(env(safe-area-inset-bottom)+66px)] right-4 z-20 flex h-[52px] items-center gap-1.5 rounded-full px-5 text-[17px] font-semibold sm:hidden"
          >
            <Plus className="h-5 w-5" strokeWidth={2.6} />
            Boulder
          </Link>,
          document.body,
        )}

      {user?.is_admin && (
        <EditSheet
          title="Wand bearbeiten"
          description="Name der Wand ändern. Foto und Boulder bleiben unverändert."
          fields={[
            {
              key: "name",
              label: "Name der Wand",
              placeholder: "Name",
              required: true,
            },
          ]}
          values={{ name: w.name }}
          open={editOpen}
          onOpenChange={setEditOpen}
          onSave={async (v) => {
            const updated = await api.renameWall(w.id, v.name);
            queryClient.setQueryData(["wall", w.id], updated);
            await queryClient.invalidateQueries();
          }}
        />
      )}

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        filter={filter}
        onChange={setFilter}
        matches={list.length}
      />
    </>
  );
}
