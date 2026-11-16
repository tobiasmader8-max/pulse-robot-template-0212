import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/AppLayout";
import { ErrorNote } from "@/components/Legend";
import Segmented from "@/components/Segmented";
import Spinner from "@/components/Spinner";

type Mode = "login" | "register";

const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: "login", label: "Anmelden" },
  { value: "register", label: "Registrieren" },
];

const ROW = "flex items-center";
const ROW_LABEL = "w-[7.5rem] shrink-0 pl-4 text-[17px]";

export default function Auth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (loading) return <Spinner full />;
  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? "/"} replace />;

  const register = mode === "register";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (register) await api.signUp(email.trim(), password, username.trim());
      else await api.signIn(email.trim(), password);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-[26rem] flex-col justify-center px-4 py-10">
      <div className="flex flex-col items-center text-center">
        <span className="flex h-[76px] w-[76px] items-center justify-center rounded-[18px] bg-card shadow-[0_4px_18px_rgba(0,0,0,0.1)]">
          <Logo className="h-12 w-12" />
        </span>
        <h1 className="title-large mt-5">Spraylog</h1>
        <p className="mt-2 max-w-[19rem] text-[15px] text-muted-foreground">
          Das Logbuch für deine Spraywall: Boulder definieren, teilen und Begehungen loggen.
        </p>
      </div>

      <Segmented
        label="Anmelden oder registrieren"
        className="mt-8"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError("");
        }}
        options={MODE_OPTIONS}
      />

      <form onSubmit={submit} className="mt-4 space-y-4">
        <div className="ios-list" style={{ "--separator-inset": "1rem" } as React.CSSProperties}>
          {register && (
            <label className={ROW}>
              <span className={ROW_LABEL}>Name</span>
              <Input
                aria-label="Benutzername"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Benutzername"
                required
                minLength={2}
                maxLength={30}
                autoComplete="nickname"
              />
            </label>
          )}
          <label className={ROW}>
            <span className={ROW_LABEL}>E-Mail</span>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@beispiel.de"
              required
              autoComplete="email"
              autoCapitalize="none"
            />
          </label>
          <label className={ROW}>
            <span className={ROW_LABEL}>Passwort</span>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={register ? "Mindestens 8 Zeichen" : "Erforderlich"}
              required
              minLength={8}
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? "Einen Moment…" : register ? "Konto erstellen" : "Anmelden"}
        </Button>
      </form>
    </div>
  );
}
