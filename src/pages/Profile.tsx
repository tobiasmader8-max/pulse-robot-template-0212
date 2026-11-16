import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { setRingShapes, useRingShapes } from "@/lib/prefs";
import { useAuth } from "@/hooks/useAuth";
import { Switch } from "@/components/ui/switch";
import EditSheet from "@/components/EditSheet";

const ROW = "flex min-h-[48px] w-full items-center gap-3 px-4 text-left active:bg-secondary";
const CHEVRON = "h-4 w-4 shrink-0 text-muted-foreground/60";
const INSET = { "--separator-inset": "3.25rem" } as React.CSSProperties;

export default function Profile() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const ringShapes = useRingShapes();
  const [sheet, setSheet] = useState<"name" | "password" | "delete" | null>(null);
  const close = (open: boolean) => !open && setSheet(null);

  const signOut = async () => {
    await api.signOut();
    queryClient.clear();
  };

  return (
    <>
      <h1 className="title-large">Profil</h1>

      <div className="ios-list mt-5 flex items-center gap-4 p-4">
        <span className="rounded-font flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#A5ABB8] to-[#858A99] text-[26px] font-semibold text-white">
          {user?.username.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[22px] font-semibold leading-tight">{user?.username}</p>
          <p className="truncate text-[15px] text-muted-foreground">{user?.email}</p>
        </div>
      </div>

      <h2 className="section-label mt-8">Konto</h2>
      <div className="ios-list mt-1.5" style={INSET}>
        <button onClick={() => setSheet("name")} className={ROW}>
          <UserRound className="h-5 w-5 shrink-0 text-primary" />
          <span className="flex-1 text-[17px]">Name ändern</span>
          <ChevronRight className={CHEVRON} strokeWidth={2.5} />
        </button>
        <button onClick={() => setSheet("password")} className={ROW}>
          <KeyRound className="h-5 w-5 shrink-0 text-primary" />
          <span className="flex-1 text-[17px]">Passwort ändern</span>
          <ChevronRight className={CHEVRON} strokeWidth={2.5} />
        </button>
        {user?.is_admin && (
          <Link to="/admin" className={ROW}>
            <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
            <span className="flex-1 text-[17px]">Admin-Bereich</span>
            <ChevronRight className={CHEVRON} strokeWidth={2.5} />
          </Link>
        )}
      </div>
      <p className="footnote mt-2 px-4">
        Passwort vergessen? Ein Admin kann dir im Admin-Bereich ein neues setzen.
      </p>

      <h2 className="section-label mt-8">Darstellung</h2>
      <div className="ios-list mt-1.5">
        <label className="relative flex min-h-[48px] cursor-pointer items-center justify-between gap-3 px-4">
          <span className="text-[17px]">Griffe auch an der Form erkennen</span>
          <Switch checked={ringShapes} onCheckedChange={setRingShapes} />
        </label>
      </div>
      <p className="footnote mt-2 px-4">
        Für Farbenblinde: Startgriffe bekommen einen Doppelring, Tritte einen gestrichelten Ring und das Top ein „T“.
        Gilt nur auf diesem Gerät.
      </p>

      <div className="ios-list mt-8">
        <button onClick={signOut} className="flex h-11 w-full items-center justify-center text-[17px] text-primary active:bg-secondary">
          Abmelden
        </button>
        <button
          onClick={() => setSheet("delete")}
          className="text-danger flex h-11 w-full items-center justify-center text-[17px] active:bg-secondary"
        >
          Konto löschen
        </button>
      </div>

      <EditSheet
        title="Name ändern"
        description="So erscheinst du bei deinen Bouldern und Begehungen."
        fields={[{ key: "username", label: "Benutzername", placeholder: "Benutzername", required: true, minLength: 2 }]}
        values={{ username: user?.username ?? "" }}
        open={sheet === "name"}
        onOpenChange={close}
        onSave={async (v) => {
          await api.updateUsername(v.username);
          await queryClient.invalidateQueries();
        }}
      />
      <EditSheet
        title="Passwort ändern"
        description="Danach wirst du auf allen anderen Geräten abgemeldet."
        fields={[
          { key: "current", label: "Aktuelles Passwort", placeholder: "Aktuelles Passwort", required: true, type: "password", autoComplete: "current-password" },
          { key: "next", label: "Neues Passwort", placeholder: "Neues Passwort (mindestens 8 Zeichen)", required: true, type: "password", minLength: 8, autoComplete: "new-password" },
        ]}
        values={{ current: "", next: "" }}
        open={sheet === "password"}
        onOpenChange={close}
        onSave={async (v) => {
          await api.changePassword(v.current, v.next);
          toast.success("Passwort geändert");
        }}
      />
      <EditSheet
        title="Konto löschen"
        description="Dein Logbuch, deine Likes und Playlists werden endgültig gelöscht. Deine Wände und Boulder bleiben für die anderen erhalten. Gib zur Bestätigung dein Passwort ein."
        fields={[{ key: "password", label: "Passwort", placeholder: "Passwort", required: true, type: "password", autoComplete: "current-password" }]}
        values={{ password: "" }}
        saveLabel="Konto endgültig löschen"
        destructive
        open={sheet === "delete"}
        onOpenChange={close}
        onSave={async (v) => {
          await api.deleteAccount(v.password);
          queryClient.clear();
        }}
      />
    </>
  );
}
