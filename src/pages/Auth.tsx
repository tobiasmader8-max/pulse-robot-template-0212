import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/holds";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/AppLayout";
import Spinner from "@/components/Spinner";

export default function Auth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<"login" | "register">("login");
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
      if (register) {
        const { confirmEmail } = await api.signUp(email.trim(), password, username.trim());
        if (confirmEmail) {
          toast.success("Fast geschafft: Bitte bestätige den Link in deiner E-Mail und melde dich dann an.", {
            duration: 10000,
          });
          setMode("login");
        }
      } else {
        await api.signIn(email.trim(), password);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-sm flex-col justify-center px-5 py-10">
      <Logo />
      <h1 className="mt-6 text-2xl font-bold">{register ? "Konto erstellen" : "Anmelden"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Das Logbuch für deine Spraywall: Boulder definieren, teilen und Begehungen loggen.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        {register && (
          <div className="space-y-1.5">
            <Label htmlFor="username">Benutzername</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={2}
              maxLength={30}
              autoComplete="nickname"
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="email">E-Mail</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Passwort</Label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={register ? "new-password" : "current-password"}
          />
          {register && <p className="text-xs text-muted-foreground">Mindestens 6 Zeichen.</p>}
        </div>

        {error && (
          <p role="alert" className="rounded-md bg-destructive/15 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Einen Moment…" : register ? "Konto erstellen" : "Anmelden"}
        </Button>
      </form>

      <button
        type="button"
        onClick={() => {
          setMode(register ? "login" : "register");
          setError("");
        }}
        className="mt-5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        {register ? "Schon ein Konto? Anmelden" : "Noch kein Konto? Jetzt registrieren"}
      </button>

      {api.mode === "local" && (
        <p className="mt-8 rounded-md border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Demo-Modus: Konten und Daten werden nur in diesem Browser gespeichert.
        </p>
      )}
    </div>
  );
}
