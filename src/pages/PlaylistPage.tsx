import { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { Button } from "@/components/ui/button";
import { NavRow } from "@/components/AppLayout";
import BoulderRow, { LIST_INSET } from "@/components/BoulderRow";
import ConfirmDelete from "@/components/ConfirmDelete";
import { ErrorNote } from "@/components/Legend";
import Spinner from "@/components/Spinner";

export default function PlaylistPage() {
  const { playlistId = "" } = useParams();
  const isLikes = playlistId === "likes";
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const likes = useQuery({ queryKey: ["likes"], queryFn: () => api.listLiked(), enabled: isLikes });
  const playlist = useQuery({
    queryKey: ["playlists", "detail", playlistId],
    queryFn: () => api.getPlaylist(playlistId),
    enabled: !isLikes,
  });
  const mine = useQuery({ queryKey: ["my-ascents"], queryFn: () => api.listMyAscents() });
  const sent = useMemo(
    () => new Set(mine.data?.filter((a) => a.style !== "project").map((a) => a.boulder_id)),
    [mine.data],
  );

  const active = isLikes ? likes : playlist;
  const boulders = isLikes ? likes.data : playlist.data?.boulders;
  const title = isLikes ? "Gefällt mir" : playlist.data?.name;

  const remove = async () => {
    try {
      await api.deletePlaylist(playlistId);
      await queryClient.invalidateQueries({ queryKey: ["playlists"] });
      navigate("/saved", { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <NavRow to="/saved" label="Gesichert">
        {!isLikes && playlist.data && (
          <ConfirmDelete
            title="Playlist löschen?"
            description="Die Boulder selbst bleiben erhalten."
            onConfirm={remove}
          >
            <Button variant="outline" size="icon" aria-label="Playlist löschen">
              <Trash2 />
            </Button>
          </ConfirmDelete>
        )}
      </NavRow>

      {active.isLoading && <Spinner />}
      {active.error && <ErrorNote>{errorMessage(active.error)}</ErrorNote>}

      {boulders && (
        <>
          <h1 className="title-large mt-1 break-words">{title}</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">{boulders.length} Boulder</p>
          {boulders.length === 0 ? (
            <p className="mt-5 rounded-xl bg-card px-4 py-3 text-[15px] text-muted-foreground">
              {isLikes
                ? "Tippe bei einem Boulder auf das Herz, dann erscheint er hier."
                : "Tippe bei einem Boulder auf das Lesezeichen oben rechts, um ihn hier abzulegen."}
            </p>
          ) : (
            <ul className="ios-list mt-5" style={LIST_INSET}>
              {boulders.map((b) => (
                <BoulderRow key={b.id} boulder={b} ids={boulders.map((x) => x.id)} sent={sent.has(b.id)} detail={`${b.gym_name} · ${b.wall_name}`} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
