import { useRef, useState } from "react";
import { Share, SquarePlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card, Hint, Page, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { importBackup, parseBackup } from "@/lib/backup";
import { todayISO } from "@/lib/dates";
import { db } from "@/lib/db";
import { calcTargets, fmt, type Profile } from "@/lib/nutrition";
import { profileProblem } from "@/lib/profile";
import { GoalFields, PersonFields, type Draft } from "./ProfileFields";

/** navigator.standalone gibt es nur auf iOS; false heißt: im Browser geöffnet. */
const inIosBrowser = () => (navigator as { standalone?: boolean }).standalone === false;

export function Onboarding() {
  const [step, setStep] = useState(() => (inIosBrowser() ? 0 : 1));
  const [p, setP] = useState<Draft>({ sex: "f", activity: 1.4, goal: "lose", pace: 0.5 });
  const [weight, setWeight] = useState<number>();
  const [error, setError] = useState<string>();
  const navigate = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const update = (x: Partial<Draft>) => { setP({ ...p, ...x }); setError(undefined); };
  const go = (n: number) => { setError(undefined); setStep(n); window.scrollTo(0, 0); };

  const next = () => {
    const problem = profileProblem(step === 1 ? { ...p, goal: "maintain" } : p, weight);
    if (problem) setError(problem);
    else go(step + 1);
  };
  const finish = async () => {
    navigate("/", { replace: true });
    const profile = p as Profile;
    const { kcal, protein, carbs, fat } = calcTargets(profile, weight!).targets;
    void navigator.storage?.persist?.();
    await db.transaction("rw", db.settings, db.targets, db.measurements, async () => {
      await db.measurements.put({ date: todayISO(), weight });
      await db.targets.put({ from: todayISO(), kcal, protein, carbs, fat });
      await db.settings.put({ id: "me", profile, manualTargets: false, addActivity: true, createdAt: Date.now() });
    });
  };
  const restore = async (f?: File) => {
    const data = f && parseBackup(await f.text());
    if (data) {
      navigate("/", { replace: true });
      await importBackup(data);
    }
    else if (f) toast.error("Diese Datei ist kein lesbares Tagwaage-Backup");
  };

  if (step === 0)
    return (
      <Page title="Erst auf den Home-Bildschirm" className="pb-8">
        <p className="text-muted-foreground">Vom Home-Bildschirm aus läuft Tagwaage im Vollbild und auch ohne Netz. Installiere sie vor der Einrichtung, denn die Daten aus Safari wandern nicht mit.</p>
        <ol className="mt-6 grid gap-3">
          <li><Card className="flex items-center gap-3"><Share className="size-5 shrink-0" strokeWidth={1.5} />In Safari auf „Teilen“ tippen</Card></li>
          <li><Card className="flex items-center gap-3"><SquarePlus className="size-5 shrink-0" strokeWidth={1.5} />„Zum Home-Bildschirm“ wählen und hinzufügen</Card></li>
          <li><Card>Tagwaage dort öffnen und einrichten</Card></li>
        </ol>
        <TextButton className="mt-6" onClick={() => go(1)}>Trotzdem im Browser nutzen</TextButton>
      </Page>
    );

  const result = step === 3 ? calcTargets(p as Profile, weight!) : undefined;
  return (
    <Page title={["", "Über dich", "Dein Ziel", "Dein Tagesbudget"][step]} onBack={step > 1 ? () => go(step - 1) : undefined} className="pb-8">
      <p className="mb-4 text-sm text-muted-foreground">Schritt {step} von 3. Alles bleibt auf diesem Gerät.</p>
      {step === 1 && <PersonFields value={p} onChange={update} weight={weight} onWeight={(w) => { setWeight(w); setError(undefined); }} />}
      {step === 2 && <GoalFields value={p} onChange={update} />}
      {result && (
        <div className="grid gap-4">
          <Card>
            <p className="text-5xl font-semibold">{fmt(result.targets.kcal)} <span className="text-lg font-normal text-muted-foreground">kcal am Tag</span></p>
            <p className="mt-4 text-sm text-muted-foreground">
              {fmt(result.targets.carbs)} g Kohlenhydrate, {fmt(result.targets.protein)} g Eiweiß, {fmt(result.targets.fat)} g Fett
            </p>
          </Card>
          <Hint>Dein geschätzter Bedarf liegt bei {fmt(result.need)} kcal. Die Formel ist ein Richtwert, du kannst das Ziel später in den Einstellungen ändern.</Hint>
          {result.raised && <Hint tone="warn">Rechnerisch läge dein Ziel noch niedriger. Tagwaage geht nicht unter {fmt(result.targets.kcal)} kcal, deshalb dauert es etwas länger.</Hint>}
          {!result.adult && p.goal !== "maintain" && <Hint tone="warn">Unter 18 berechnet Tagwaage kein Ab- oder Zunehmen, sondern deinen Bedarf. Besprich ein Gewichtsziel bitte ärztlich.</Hint>}
          <Hint>Nicht geeignet als Grundlage in Schwangerschaft und Stillzeit, bei Essstörungen oder Erkrankungen. Frag dann deine Ärztin oder deinen Arzt.</Hint>
        </div>
      )}
      {error && <div className="mt-4"><Hint tone="warn">{error}</Hint></div>}
      <Button size="lg" className="mt-6 h-12 w-full text-base" onClick={step === 3 ? finish : next}>{step === 3 ? "Tagebuch starten" : "Weiter"}</Button>
      {step === 1 && (
        <>
          <TextButton className="mt-2" onClick={() => file.current?.click()}>Backup einspielen</TextButton>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
        </>
      )}
    </Page>
  );
}
