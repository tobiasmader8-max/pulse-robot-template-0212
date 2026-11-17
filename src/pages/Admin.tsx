import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, KeyRound, Search, Trash2, UserCog, UserPen } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/holds";
import { useAuth } from "@/hooks/useAuth";
import { NavRow } from "@/components/AppLayout";
import BoulderRow, { LIST_INSET } from "@/components/BoulderRow";
import ConfirmDelete from "@/components/ConfirmDelete";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EditSheet from "@/components/EditSheet";
import { ErrorNote } from "@/components/Legend";
import Segmented from "@/components/Segmented";
import Spinner from "@/components/Spinner";

type Tab = "users" | "boulders" | "gyms";

const TABS: { value: Tab; label: string }[] = [
  { value: "users", label: "Benutzer" },
  { value: "boulders", label: "Boulder" },
  { value: "gyms", label: "Hallen" },
];

function DeleteButton({ label, title, description, onConfirm }: { label: string; title: string; description: string; onConfirm: () => void }) {
  return (
    <ConfirmDelete title={title} description={description} onConfirm={onConfirm}>
      <button
        aria-label={label}
        className="text-danger flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-secondary"
      >
        <Trash2 className="h-[18px] w-[18px]" />
      </button>
    </ConfirmDelete>
  );
}

export default function Admin() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("users");
  const [resetFor, setResetFor] = useState<{ id: string; username: string } | null>(null);
  const [adminsFor, setAdminsFor] = useState<string | null>(null);
  const [ownerFor, setOwnerFor] = useState<string | null>(null);
  const [ownerQuery, setOwnerQuery] = useState("");
  /** The account picked in "Ersteller ändern", applied only after an explicit confirmation. */
  const [ownerPick, setOwnerPick] = useState<string | null>(null);
  const overview = useQuery({
    queryKey: ["admin"],
    queryFn: () => api.adminOverview(),
    enabled: !!user?.is_admin,
  });

  if (!user?.is_admin) return <Navigate to="/profile" replace />;

  const run = async (action: () => Promise<void>, done: string) => {
    try {
      await action();
      await queryClient.invalidateQueries();
      toast.success(done);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const data = overview.data;

  /** Gym-admin rights change at once, so each change offers an immediate undo. */
  const toggleGymAdmin = async (gymId: string, userId: string, name: string, on: boolean) => {
    try {
      await api.adminSetGymAdmin(gymId, userId, on);
      await queryClient.invalidateQueries();
      toast(on ? `${name} ist jetzt Hallen-Admin` : `${name} ist kein Hallen-Admin mehr`, {
        action: {
          label: "Rückgängig",
          onClick: () => run(() => api.adminSetGymAdmin(gymId, userId, !on), "Rückgängig gemacht"),
        },
      });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <NavRow to="/profile" label="Profil" />
      <h1 className="title-large mt-1">Admin</h1>

      <Segmented label="Bereich" className="mt-4" value={tab} onChange={(v) => setTab(v)} options={TABS} />

      {overview.isLoading && <Spinner />}
      {overview.error && (
        <div className="mt-5">
          <ErrorNote>{errorMessage(overview.error)}</ErrorNote>
        </div>
      )}

      {data && tab === "users" && (
        <>
          <h2 className="section-label mt-6">{data.users.length} Benutzer</h2>
          <ul className="ios-list mt-1.5">
            {data.users.map((u) => (
              <li key={u.id} className="flex min-h-[60px] items-center gap-2 py-2 pl-4 pr-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[17px]">
                    <span className="truncate">{u.username}</span>
                    {u.is_admin && <span className="tag bg-primary/[0.14] text-primary">Admin</span>}
                  </p>
                  <p className="truncate text-[13px] text-muted-foreground">
                    {u.email} · seit {formatDate(u.created_at)} · {u.boulder_count} Boulder · {u.ascent_count} Logs
                  </p>
                </div>
                {u.id !== user.id && (
                  <>
                    <ConfirmDelete
                      title={u.is_admin ? `${u.username} das Admin-Recht entziehen?` : `${u.username} zum Admin machen?`}
                      description={
                        u.is_admin
                          ? "Die Person kann danach keine Konten, Hallen oder fremden Boulder mehr verwalten."
                          : "Admins dürfen alles: Konten, Hallen und alle Boulder löschen und andere zu Admins machen."
                      }
                      confirmLabel={u.is_admin ? "Entziehen" : "Zum Admin machen"}
                      destructive={u.is_admin}
                      onConfirm={() =>
                        run(() => api.adminSetAdmin(u.id, !u.is_admin), u.is_admin ? "Admin-Recht entzogen" : "Zum Admin gemacht")
                      }
                    >
                      <button className="flex h-11 shrink-0 items-center px-2 text-[15px] text-primary active:opacity-60">
                        {u.is_admin ? "Admin entziehen" : "Admin geben"}
                      </button>
                    </ConfirmDelete>
                    <button
                      onClick={() => setResetFor({ id: u.id, username: u.username })}
                      aria-label={`Neues Passwort für ${u.username} setzen`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary active:bg-secondary"
                    >
                      <KeyRound className="h-[18px] w-[18px]" />
                    </button>
                    <DeleteButton
                      label={`${u.username} löschen`}
                      title={`${u.username} löschen?`}
                      description="Konto, Logbuch, Likes und Playlists werden gelöscht. Wände und Boulder der Person bleiben erhalten."
                      onConfirm={() => run(() => api.adminDeleteUser(u.id), "Konto gelöscht")}
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {data && tab === "boulders" && (
        <>
          <h2 className="section-label mt-6">{data.boulders.length} Boulder</h2>
          {data.boulders.length > 0 && (
            <ul className="ios-list mt-1.5" style={LIST_INSET}>
              {data.boulders.map((b) => (
                <BoulderRow
                  key={b.id}
                  boulder={b}
                  detail={`${b.creator_name} · ${b.gym_name} · ${b.wall_name}`}
                  action={
                    <div className="flex shrink-0 items-center">
                      <button
                        onClick={() => {
                          setOwnerQuery("");
                          setOwnerPick(null);
                          setOwnerFor(b.id);
                        }}
                        aria-label={`Ersteller von ${b.name} ändern`}
                        title="Ersteller ändern"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary active:bg-secondary"
                      >
                        <UserPen className="h-[18px] w-[18px]" />
                      </button>
                      <DeleteButton
                        label={`${b.name} löschen`}
                        title={`„${b.name}“ löschen?`}
                        description="Der Boulder und alle zugehörigen Begehungen werden endgültig gelöscht."
                        onConfirm={() => run(() => api.deleteBoulder(b.id), "Boulder gelöscht")}
                      />
                    </div>
                  }
                />
              ))}
            </ul>
          )}
        </>
      )}

      <EditSheet
        title="Neues Passwort setzen"
        description={`Für ${resetFor?.username ?? ""}. Gib das Passwort persönlich weiter; die Person wird überall abgemeldet und sollte es danach im Profil ändern.`}
        fields={[{ key: "password", label: "Neues Passwort", placeholder: "Neues Passwort (mindestens 8 Zeichen)", required: true, minLength: 8 }]}
        values={{ password: "" }}
        saveLabel="Passwort setzen"
        open={!!resetFor}
        onOpenChange={(open) => !open && setResetFor(null)}
        onSave={async (v) => {
          if (resetFor) await api.adminSetPassword(resetFor.id, v.password);
          toast.success("Passwort gesetzt");
        }}
      />

      {data && tab === "gyms" && (
        <>
          <h2 className="section-label mt-6">{data.gyms.length} Hallen</h2>
          {data.gyms.length > 0 && (
            <ul className="ios-list mt-1.5">
              {data.gyms.map((g) => (
                <li key={g.id} className="flex min-h-[60px] items-center gap-2 py-2 pl-4 pr-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px]">{g.name}</p>
                    <p className="truncate text-[13px] text-muted-foreground">
                      {[g.location, `${g.wall_count} Wände`, `${g.boulder_count} Boulder`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <button
                    onClick={() => setAdminsFor(g.id)}
                    aria-label={`Admins von ${g.name} festlegen`}
                    className="tabular flex h-11 shrink-0 items-center gap-1 rounded-full px-2 text-[15px] text-primary active:bg-secondary"
                  >
                    <UserCog className="h-[18px] w-[18px]" />
                    {g.admin_ids.length}
                  </button>
                  <DeleteButton
                    label={`${g.name} löschen`}
                    title={`„${g.name}“ löschen?`}
                    description={`Die Halle mit ${g.wall_count} Wänden und ${g.boulder_count} Bouldern wird endgültig gelöscht.`}
                    onConfirm={() => run(() => api.deleteGym(g.id), "Halle gelöscht")}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {(() => {
        const boulder = data?.boulders.find((b) => b.id === ownerFor);
        const q = ownerQuery.trim().toLowerCase();
        const people = (data?.users ?? []).filter(
          (u) => !q || u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
        );
        const pick = data?.users.find((u) => u.id === ownerPick);
        return (
          <Dialog open={!!boulder} onOpenChange={(open) => !open && setOwnerFor(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Ersteller ändern</DialogTitle>
                <DialogDescription>
                  {boulder ? `„${boulder.name}“` : ""} wird der gewählten Person zugeordnet. Sie kann ihn danach bearbeiten
                  und löschen.
                </DialogDescription>
              </DialogHeader>
              <label className="flex h-11 items-center gap-2 rounded-[10px] bg-secondary px-3">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  type="search"
                  value={ownerQuery}
                  onChange={(e) => setOwnerQuery(e.target.value)}
                  placeholder="Name oder E-Mail suchen"
                  aria-label="Konto suchen"
                  className="min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
                />
              </label>
              <ul className="ios-list max-h-[50dvh] overflow-y-auto">
                {people.map((u) => {
                  const current = boulder?.created_by === u.id;
                  const picked = (ownerPick ?? boulder?.created_by) === u.id;
                  return (
                    <li key={u.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={picked}
                        onClick={() => setOwnerPick(current ? null : u.id)}
                        className="flex min-h-[52px] w-full items-center gap-3 px-4 py-1.5 text-left active:bg-secondary"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[17px]">
                            {u.username}
                            {current && <span className="text-muted-foreground"> · aktuell</span>}
                          </span>
                          <span className="block truncate text-[13px] text-muted-foreground">{u.email}</span>
                        </span>
                        <Check className={picked ? "h-5 w-5 text-primary" : "h-5 w-5 opacity-0"} strokeWidth={3} />
                      </button>
                    </li>
                  );
                })}
                {people.length === 0 && <li className="px-4 py-3 text-[15px] text-muted-foreground">Kein Konto gefunden.</li>}
              </ul>
              <Button
                size="lg"
                className="w-full"
                disabled={!boulder || !pick}
                onClick={() => {
                  if (!boulder || !pick) return;
                  setOwnerFor(null);
                  run(() => api.adminSetCreator(boulder.id, pick.id), `${pick.username} ist jetzt Ersteller`);
                }}
              >
                {pick && boulder ? `An ${pick.username} übertragen` : "Konto auswählen"}
              </Button>
            </DialogContent>
          </Dialog>
        );
      })()}
      {(() => {
        const gym = data?.gyms.find((g) => g.id === adminsFor);
        return (
          <Dialog open={!!gym} onOpenChange={(open) => !open && setAdminsFor(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Admins der Halle</DialogTitle>
                <DialogDescription>
                  {gym ? `„${gym.name}“: ` : ""}Hallen-Admins dürfen Halle und Wände bearbeiten, Wände anlegen und in dieser Halle
                  Boulder, Kommentare und Bewertungen entfernen.
                </DialogDescription>
              </DialogHeader>
              <ul className="ios-list">
                {data?.users.map((u) => {
                  const on = !!gym?.admin_ids.includes(u.id);
                  return (
                    <li key={u.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => gym && toggleGymAdmin(gym.id, u.id, u.username, !on)}
                        className="flex min-h-[52px] w-full items-center gap-3 px-4 py-1.5 text-left active:bg-secondary"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[17px]">{u.username}</span>
                          <span className="block truncate text-[13px] text-muted-foreground">{u.email}</span>
                        </span>
                        <Check className={on ? "h-5 w-5 text-primary" : "h-5 w-5 opacity-0"} strokeWidth={3} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </DialogContent>
          </Dialog>
        );
      })()}
    </>
  );
}
