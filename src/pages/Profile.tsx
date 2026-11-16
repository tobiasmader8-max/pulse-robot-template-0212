import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";

export default function Profile() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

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

      {user?.is_admin && (
        <div className="ios-list mt-8">
          <Link to="/admin" className="flex min-h-[48px] items-center gap-3 px-4 active:bg-secondary">
            <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
            <span className="flex-1 text-[17px]">Admin-Bereich</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
          </Link>
        </div>
      )}

      <div className="ios-list mt-8">
        <button onClick={signOut} className="text-danger flex h-11 w-full items-center justify-center text-[17px] active:bg-secondary">
          Abmelden
        </button>
      </div>
      <p className="footnote mt-2 px-4">
        Deine Boulder und Begehungen bleiben gespeichert und sind nach dem nächsten Anmelden wieder da.
      </p>
    </>
  );
}
