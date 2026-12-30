import { useState } from "react";
import { Card, Field, Hint, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { pair, pull, unpair, validCode, type Bridge } from "@/lib/bridge";

/** Verbindung zu Pulswerk */
export function BridgeCard({ bridge }: { bridge?: Bridge }) {
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async (job: () => Promise<string | undefined>) => {
    setBusy(true);
    setError("");
    try {
      setError((await job()) ?? "");
    } catch {
      setError("Zwischenspeicher nicht erreichbar. Versuche es später noch einmal");
    }
    setBusy(false);
  };
  const unpairing = async () => {
    try {
      await unpair();
    } catch {
      return "Getrennt. Die Antworten zum Essen ließen sich im Zwischenspeicher nicht löschen";
    }
  };
  const connect = () => run(async () => {
    const text = code.trim();
    if (!validCode(text)) return "Der Code hat 24 Zeichen. Kopiere ihn in Pulswerk unter Einstellungen, Deine Daten";
    if ((await pair(text)) === "unbekannt") return "Unter diesem Code liegt nichts. Kopiere ihn in Pulswerk noch einmal";
    setCode("");
  });
  if (bridge)
    return (
      <Card className="mt-3 grid gap-1">
        <p>Mit Pulswerk verbunden</p>
        <p className="text-sm text-muted-foreground">Aktivitäten und Gewicht kommen von dort. Zurück gehen Antworten für das Tagebuch, etwa ob du Koffein, Fleisch oder viel Zucker hattest, und deine Kalorien. Was du genau gegessen hast, bleibt hier</p>
        <p className="text-sm text-muted-foreground">{bridge.last ? `Zuletzt abgeholt am ${new Date(bridge.last).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}` : "Noch nicht abgeholt"}</p>
        <div className="flex gap-5">
          <TextButton disabled={busy} onClick={() => void run(async () => void (await pull()))}>Jetzt abholen</TextButton>
          <TextButton disabled={busy} onClick={() => void run(unpairing)}>Trennen</TextButton>
        </div>
        {error && <Hint tone="warn">{error}</Hint>}
      </Card>
    );
  return (
    <Card className="mt-3 grid gap-3">
      <Field label="Code aus Pulswerk" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <Button className="h-12" variant="secondary" disabled={busy || !code.trim()} onClick={() => void connect()}>Mit Pulswerk verbinden</Button>
      {error ? <Hint tone="warn">{error}</Hint> : <Hint>Aktivitäten und Gewicht erscheinen dann von selbst. Kommt ein Training an, gilt für den Tag Pausetag plus Verbrauch. Das Tagebuch in Pulswerk bekommt dafür Antworten zum Essen, etwa Koffein, Fleisch oder viel Zucker</Hint>}
    </Card>
  );
}
