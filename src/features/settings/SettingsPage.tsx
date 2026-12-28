import { useRef, useState } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Card, Choice, Field, Hint, NumField, Page, Section, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { GoalFields, PersonFields, type Draft } from "@/features/onboarding/ProfileFields";
import { exportJson, importBackup, parseBackup, toCsv, wipe } from "@/lib/backup";
import { todayISO } from "@/lib/dates";
import { db, latestWeight, useSettings, useTargets, type Settings } from "@/lib/db";
import { fmt, minKcal, type Profile, type TargetRow, type Targets } from "@/lib/nutrition";
import { profileProblem, refreshTargets, saveTargets } from "@/lib/profile";

/** In der installierten App gibt es keinen Download, dort hilft das Teilen-Menü. Liefert false bei Abbruch. */
async function shareFile(name: string, type: string, text: string) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return false;
    }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

function ProfileCard({ settings }: { settings: Settings }) {
  const [p, setP] = useState<Draft>(settings.profile);
  const [error, setError] = useState<string>();
  const change = (x: Partial<Draft>) => { setP({ ...p, ...x }); setError(undefined); };
  const save = async () => {
    const problem = profileProblem(p, await latestWeight());
    if (problem) return setError(problem);
    await db.settings.update("me", { profile: p as Profile });
    await refreshTargets();
    toast("Profil gespeichert");
  };
  return (
    <Card className="grid gap-4">
      <PersonFields value={p} onChange={change} />
      <GoalFields value={p} onChange={change} />
      {error && <Hint tone="warn">{error}</Hint>}
      <Button className="h-12" onClick={save}>Profil speichern</Button>
    </Card>
  );
}

function TargetCard({ settings, current }: { settings: Settings; current: TargetRow }) {
  const [t, setT] = useState<Partial<Targets>>(current);
  const fromMacros = (t.protein ?? 0) * 4 + (t.carbs ?? 0) * 4 + (t.fat ?? 0) * 9;
  const ok = !!t.kcal && t.kcal >= 500 && t.kcal <= 10_000 && [t.protein, t.carbs, t.fat].every((v) => v !== undefined);
  const set = (k: keyof Targets) => (v?: number) => setT((old) => ({ ...old, [k]: v }));
  const save = async () => {
    await saveTargets(t as Targets);
    await db.settings.update("me", { manualTargets: true });
    toast("Ziel gilt ab heute");
  };
  return (
    <Card className="grid gap-3">
      <Hint>{settings.manualTargets ? "Von Hand gesetzt" : "Wird aus Profil und Gewicht berechnet. Speicherst du hier eigene Werte, bleiben sie fest."}</Hint>
      <NumField label="Energie" suffix="kcal" value={t.kcal} onValue={set("kcal")} />
      <NumField label="Kohlenhydrate" suffix="g" value={t.carbs} onValue={set("carbs")} />
      <NumField label="Eiweiß" suffix="g" value={t.protein} onValue={set("protein")} />
      <NumField label="Fett" suffix="g" value={t.fat} onValue={set("fat")} />
      {ok && Math.abs(fromMacros - t.kcal!) > t.kcal! * 0.05 && <Hint>Die drei Nährstoffe ergeben zusammen {fmt(fromMacros)} kcal</Hint>}
      {!!t.kcal && t.kcal < minKcal(settings.profile.sex) && <Hint tone="warn">Unter {fmt(minKcal(settings.profile.sex))} kcal am Tag fehlen dem Körper leicht wichtige Nährstoffe. Mach das nur mit ärztlicher Begleitung.</Hint>}
      <Button className="h-12" disabled={!ok} onClick={save}>Eigenes Ziel speichern</Button>
      {settings.manualTargets && <TextButton onClick={async () => { await db.settings.update("me", { manualTargets: false }); await refreshTargets(); toast("Ziel wird wieder berechnet"); }}>Wieder berechnen lassen</TextButton>}
    </Card>
  );
}

export default function SettingsPage() {
  const settings = useSettings();
  const targets = useTargets();
  const { theme = "system", setTheme } = useTheme();
  const [key, setKey] = useState<string>();
  const [confirm, setConfirm] = useState<{ title: string; text: string; action: string; run: () => Promise<unknown> }>();
  const file = useRef<HTMLInputElement>(null);
  const current = targets?.[targets.length - 1];
  if (!settings || !current) return null;

  const backup = async () => {
    if (!(await shareFile(`tagwaage-${todayISO()}.json`, "application/json", await exportJson()))) return;
    await db.settings.update("me", { lastBackup: Date.now() });
  };
  const restore = async (f?: File) => {
    if (!f) return;
    const data = parseBackup(await f.text());
    if (!data) return toast.error("Diese Datei ist kein lesbares Tagwaage-Backup");
    setConfirm({
      title: "Backup einspielen?", action: "Ersetzen",
      text: `Alle jetzigen Daten werden durch das Backup mit ${data.entries.length} Einträgen ersetzt.`,
      run: async () => { await importBackup(data); toast("Backup eingespielt"); },
    });
  };
  return (
    <Page title="Einstellungen" back="/">
      <Section title="Tagesziel" className="mt-2"><TargetCard key={`${current.from}${current.kcal}${current.protein}${settings.manualTargets}`} settings={settings} current={current} /></Section>
      <Section title="Sport">
        <Card><label className="flex min-h-11 items-center justify-between gap-4"><span>Sport zum Budget dazurechnen<span className="block text-sm text-muted-foreground">Verbrannte Kalorien darfst du dann zusätzlich essen</span></span>
          <Switch checked={settings.addActivity} onCheckedChange={(addActivity) => void db.settings.update("me", { addActivity })} /></label></Card>
      </Section>
      <Section title="Darstellung"><Choice label="Farben" value={theme} onChange={setTheme} options={[{ value: "system", label: "Wie iPhone" }, { value: "light", label: "Hell" }, { value: "dark", label: "Dunkel" }]} /></Section>
      <Section title="Daten sichern">
        <Card className="grid gap-3">
          <Hint>Alles liegt nur auf diesem Gerät. Löschst du die App vom Home-Bildschirm, sind die Daten weg. Sichere das Backup deshalb regelmäßig in „Dateien“.</Hint>
          <Button className="h-12" onClick={backup}>Backup sichern</Button>
          <Button variant="secondary" className="h-12" onClick={() => file.current?.click()}>Backup einspielen</Button>
          <Button variant="secondary" className="h-12" onClick={async () => shareFile(`tagebuch-${todayISO()}.csv`, "text/csv", toCsv(await db.entries.orderBy("date").toArray()))}>Tagebuch als CSV</Button>
          <input ref={file} type="file" accept=".json,application/json" hidden data-testid="backup-file" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
          <Hint>{settings.lastBackup ? `Letztes Backup am ${new Date(settings.lastBackup).toLocaleDateString("de-DE")}` : "Noch kein Backup"}</Hint>
        </Card>
      </Section>
      <Section title="Profil"><ProfileCard settings={settings} /></Section>
      <Section title="US-Datenbank">
        <Card className="grid gap-3">
          <Field label="Eigener USDA-Schlüssel, optional" value={key ?? settings.usdaKey ?? ""} onChange={(e) => setKey(e.target.value)} autoCapitalize="none" spellCheck={false} />
          <Hint>Ohne Schlüssel sind nur wenige Abfragen pro Stunde möglich. Kostenlos unter <a className="underline underline-offset-4" href="https://fdc.nal.usda.gov/api-key-signup" target="_blank" rel="noreferrer">fdc.nal.usda.gov</a>. Er wird nicht ins Backup geschrieben.</Hint>
          <Button className="h-12" variant="secondary" disabled={key === undefined} onClick={async () => { await db.settings.update("me", { usdaKey: key?.trim() || undefined }); setKey(undefined); toast("Schlüssel gespeichert"); }}>Schlüssel speichern</Button>
        </Card>
      </Section>
      <Section title="Quellen">
        <Card className="grid gap-2 text-sm leading-5 text-muted-foreground">
          <p>Produkte: <a className="underline underline-offset-4" href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, Datenbank unter der Open Database License, Bilder unter CC BY-SA</p>
          <p>Grundnahrungsmittel: Max Rubner-Institut (2025): <a className="underline underline-offset-4" href="https://doi.org/10.25826/Data20251217-134202-0" target="_blank" rel="noreferrer">Bundeslebensmittelschlüssel (BLS), Version 4.0</a>, CC BY 4.0, Auswahl der Nährstoffe und Einheiten angepasst</p>
          <p>US-Lebensmittel: U.S. Department of Agriculture, FoodData Central</p>
          <p>Suchbegriffe und Barcodes gehen an diese Datenbanken. Dein Tagebuch und deine Messwerte werden nicht übertragen.</p>
          <p>Gestaltung nach „unslop“ von Damir Sokolovsky, CC BY 4.0</p>
        </Card>
      </Section>
      <Section title="Alles löschen">
        <Button variant="outline" className="h-12 w-full text-destructive" onClick={() => setConfirm({ title: "Wirklich alles löschen?", text: "Tagebuch, Rezepte, Messungen und Einstellungen verschwinden endgültig von diesem Gerät.", action: "Alles löschen", run: wipe })}>Alle Daten löschen</Button>
      </Section>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(undefined)}>
        <AlertDialogContent className="max-w-[calc(100vw-2rem)] rounded-2xl sm:max-w-md">
          <AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription>{confirm?.text}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter className="gap-2"><AlertDialogCancel className="h-12">Abbrechen</AlertDialogCancel><AlertDialogAction className="h-12" onClick={() => void confirm?.run().catch(() => toast.error("Das hat nicht geklappt, deine Daten sind unverändert"))}>{confirm?.action}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}
