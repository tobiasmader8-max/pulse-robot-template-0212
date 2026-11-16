import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage, formatDate, gradeIndex } from "@/lib/holds";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { NavRow } from "@/components/AppLayout";
import ConfirmDelete from "@/components/ConfirmDelete";
import BoulderRow, { LIST_INSET } from "@/components/BoulderRow";
import { ErrorNote } from "@/components/Legend";
import Segmented from "@/components/Segmented";
import Spinner from "@/components/Spinner";
import WallCanvas from "@/components/WallCanvas";

type Sort = "new" | "hard" | "easy" | "popular";

const SORT_OPTIONS: { value: Sort; label: string }[] = [
  { value: "new", label: "Neueste" },
  { value: "hard", label: "Schwerste" },
  { value: "easy", label: "Leichteste" },
  { value: "popular", label: "Beliebt" },
];

export default function WallDetail() {
  const { wallId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("new");

  const wall = useQuery({ queryKey: ["wall", wallId], queryFn: () => api.getWall(wallId) });
  const boulders = useQuery({ queryKey: ["boulders", wallId], queryFn: () => api.listBoulders(wallId) });
  const mine = useQuery({ queryKey: ["my-ascents"], queryFn: () => api.listMyAscents() });

  const sent = useMemo(
    () => new Set(mine.data?.filter((a) => a.style !== "project").map((a) => a.boulder_id)),
    [mine.data],
  );

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const items = (boulders.data ?? []).filter(
      (b) => !q || b.name.toLowerCase().includes(q) || b.creator_name.toLowerCase().includes(q) || b.grade.toLowerCase() === q,
    );
    if (sort === "hard") items.sort((a, b) => gradeIndex(b.grade) - gradeIndex(a.grade));
    if (sort === "easy") items.sort((a, b) => gradeIndex(a.grade) - gradeIndex(b.grade));
    if (sort === "popular") items.sort((a, b) => b.like_count + b.ascent_count - (a.like_count + a.ascent_count));
    return items;
  }, [boulders.data, search, sort]);

  if (wall.isLoading) return <Spinner />;
  if (wall.error || !wall.data) {
    return (
      <>
        <NavRow to="/" label="Hallen" />
        <ErrorNote>{errorMessage(wall.error ?? "Wand nicht gefunden.")}</ErrorNote>
      </>
    );
  }
  const w = wall.data;
  const total = boulders.data?.length ?? 0;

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
      </NavRow>

      <h1 className="title-large mt-1 break-words">{w.name}</h1>
      <p className="mt-1 text-[15px] text-muted-foreground">
        von {w.creator_name} · {formatDate(w.created_at)}
      </p>

      <WallCanvas imageUrl={w.image_url} width={w.width} height={w.height} holds={[]} className="mt-4 rounded-2xl" />

      <Button asChild size="lg" className="mt-4 w-full sm:w-auto">
        <Link to={`/wall/${w.id}/new`}>
          <Plus strokeWidth={2.6} />
          Neuer Boulder
        </Link>
      </Button>

      <h2 className="mt-8 text-[22px] font-bold">
        Boulder {total > 0 && <span className="tabular font-normal text-muted-foreground">{total}</span>}
      </h2>

      {boulders.isLoading && <Spinner />}
      {boulders.data && total === 0 && (
        <p className="mt-2 text-[15px] text-muted-foreground">
          An dieser Wand gibt es noch keinen Boulder. Tippe auf „Neuer Boulder“ und markiere die Griffe.
        </p>
      )}

      {total > 0 && (
        <>
          <label className="mt-3 flex h-9 items-center gap-1.5 rounded-[10px] bg-secondary px-2">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Suchen"
              aria-label="Boulder suchen"
              className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
            />
          </label>
          <Segmented
            label="Sortierung"
            className="mt-2"
            value={sort}
            onChange={(v) => setSort(v)}
            options={SORT_OPTIONS}
          />
        </>
      )}

      {total > 0 && list.length === 0 && (
        <p className="mt-6 text-center text-[15px] text-muted-foreground">Keine Ergebnisse für „{search}“</p>
      )}

      {list.length > 0 && (
        <ul className="ios-list mt-4" style={LIST_INSET}>
          {list.map((b) => (
            <BoulderRow key={b.id} boulder={b} sent={sent.has(b.id)} />
          ))}
        </ul>
      )}
    </>
  );
}
