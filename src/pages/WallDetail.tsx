import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage, formatDate, gradeIndex } from "@/lib/holds";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ConfirmDelete from "@/components/ConfirmDelete";
import { GradeBadge } from "@/components/Legend";
import Spinner from "@/components/Spinner";
import WallCanvas from "@/components/WallCanvas";

type Sort = "new" | "hard" | "easy" | "popular";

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
    if (sort === "popular") items.sort((a, b) => b.ascent_count - a.ascent_count);
    return items;
  }, [boulders.data, search, sort]);

  if (wall.isLoading) return <Spinner />;
  if (wall.error || !wall.data) {
    return <p className="text-sm text-red-300">{errorMessage(wall.error ?? "Wand nicht gefunden.")}</p>;
  }
  const w = wall.data;

  const remove = async () => {
    try {
      await api.deleteWall(w.id);
      await queryClient.invalidateQueries();
      toast.success("Wand gelöscht.");
      navigate("/", { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" />
        Alle Wände
      </Link>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{w.name}</h1>
          <p className="text-sm text-muted-foreground">
            von {w.creator_name} · {formatDate(w.created_at)}
          </p>
        </div>
        <div className="flex gap-2">
          {w.created_by === user?.id && (
            <ConfirmDelete
              title="Wand löschen?"
              description="Das Foto, alle Boulder dieser Wand und deren Begehungen werden endgültig gelöscht."
              onConfirm={remove}
            >
              <Button variant="outline" size="icon" aria-label="Wand löschen">
                <Trash2 className="h-4 w-4" />
              </Button>
            </ConfirmDelete>
          )}
          <Button asChild>
            <Link to={`/wall/${w.id}/new`}>
              <Plus className="h-4 w-4" />
              Neuer Boulder
            </Link>
          </Button>
        </div>
      </div>

      <WallCanvas imageUrl={w.image_url} width={w.width} height={w.height} holds={[]} className="mt-4 rounded-xl border" />

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">
          Boulder <span className="tabular text-muted-foreground">{boulders.data?.length ?? ""}</span>
        </h2>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Suchen…"
          aria-label="Boulder suchen"
          className="h-9 w-36 sm:w-48"
        />
        <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
          <SelectTrigger className="h-9 w-36" aria-label="Sortierung">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="new">Neueste</SelectItem>
            <SelectItem value="hard">Schwerste</SelectItem>
            <SelectItem value="easy">Leichteste</SelectItem>
            <SelectItem value="popular">Beliebteste</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {boulders.isLoading && <Spinner />}
      {boulders.data?.length === 0 && (
        <p className="mt-4 rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
          An dieser Wand gibt es noch keinen Boulder. Tippe auf „Neuer Boulder“ und markiere die Griffe.
        </p>
      )}
      {boulders.data && boulders.data.length > 0 && list.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">Kein Boulder passt zu „{search}“.</p>
      )}

      <ul className="mt-3 divide-y rounded-xl border bg-card empty:hidden">
        {list.map((b) => (
          <li key={b.id}>
            <Link to={`/boulder/${b.id}`} className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-accent">
              <GradeBadge grade={b.grade} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{b.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {b.creator_name} · {b.holds.length} Griffe · {b.ascent_count}{" "}
                  {b.ascent_count === 1 ? "Begehung" : "Begehungen"}
                </p>
              </div>
              {sent.has(b.id) && (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-green-500/20 text-green-400" title="Von dir geklettert">
                  <Check className="h-4 w-4" aria-label="Von dir geklettert" />
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
