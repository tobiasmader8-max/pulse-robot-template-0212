import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "react-router-dom";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Card, Choice, Field, Fold, Hint, Page, Section } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { backupDate, exportJson, importBackup, parseBackup, toCsv, wipe } from "@/lib/backup";
import { todayISO } from "@/lib/dates";
import { db, latestWeight, useSettings } from "@/lib/db";
import { cn } from "@/lib/utils";
import { AiCard } from "./AiCard";
import { GoalCard } from "./GoalCard";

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

const Line = ({ detail, children, className, onClick }: { detail?: string; children: string; className?: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className={cn("flex min-h-12 w-full items-center justify-between gap-3 text-left", className)}>{children}{detail && <span className="text-sm text-muted-foreground">{detail}</span>}</button>
);

const count = (n: number) => `${n.toLocaleString("de-DE")} ${n === 1 ? "Tagebucheintrag" : "Tagebucheinträge"}`;
/** Datum des letzten Backups für die Rückfrage vor dem Löschen */
const day = (t: number) => new Date(t).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });

export default function SettingsPage() {
  const settings = useSettings();
  const weight = useLiveQuery(async () => (await latestWeight()) ?? null);
  const { theme = "system", setTheme } = useTheme();
  const [key, setKey] = useState<string>();
  const [confirm, setConfirm] = useState<{ title: string; text: string; action: string; danger?: boolean; run: () => Promise<unknown> }>();
  const file = useRef<HTMLInputElement>(null);
  const ready = !!settings && weight !== undefined;
  const aiRef = useRef<HTMLDivElement>(null), sportRef = useRef<HTMLDivElement>(null);
  const [params] = useSearchParams();
  const jump = params.has("ki") ? aiRef : params.has("sport") ? sportRef : undefined;
  // Nach dem Hochscrollen der Seite zum verlinkten Bereich springen.
  useEffect(() => { if (ready && jump) requestAnimationFrame(() => jump.current?.scrollIntoView()); }, [ready, jump]);
  if (!settings || weight === undefined) return null;

  const backup = async () => {
    if (!(await shareFile(`tagwaage-${todayISO()}.json`, "application/json", await exportJson()))) return;
    await db.settings.update("me", { lastBackup: Date.now() });
  };
  const restore = async (f?: File) => {
    if (!f) return;
    const text = await f.text(), data = parseBackup(text), at = backupDate(text);
    if (!data) return toast.error("Diese Datei ist kein lesbares Tagwaage-Backup");
    const now = await db.entries.count();
    setConfirm({
      title: "Backup einspielen?", action: "Ersetzen",
      danger: true,
      text: `Das Backup${at ? ` vom ${day(at.getTime())}` : ""} enthält ${count(data.entries.length)}. Es ersetzt alle jetzigen Daten, darunter ${count(now)}.`,
      run: async () => { await importBackup(data); toast("Backup eingespielt"); },
    });
  };
  return (
    <Page title="Einstellungen" back="/">
      <Section title="Mein Ziel" className="mt-2"><GoalCard goals={settings.goals} weight={weight ?? undefined} initial={params.get("tag")} /></Section>
      <div ref={aiRef} className="scroll-mt-16"><Section title="Foto-Erkennung"><AiCard ai={settings.ai} /></Section></div>
      <div ref={sportRef} className="scroll-mt-16"><Section title="Sport">
        <Card><label className="flex min-h-11 items-center justify-between gap-4"><span>Sport zum Budget dazurechnen<span className="block text-sm text-muted-foreground">Erhöht das Ziel der Tagesart um eingetragenen Sport</span></span>
          <Switch checked={settings.addActivity} onCheckedChange={(addActivity) => void db.settings.update("me", { addActivity })} /></label></Card>
      </Section></div>
      <Section title="Darstellung"><Choice wide hideLabel label="Farben" value={theme} onChange={setTheme} options={[{ value: "system", label: "Wie iPhone" }, { value: "light", label: "Hell" }, { value: "dark", label: "Dunkel" }]} /></Section>
      <Section title="Daten sichern">
        <Card className="divide-y py-1">
          <Line onClick={() => void backup()} detail={settings.lastBackup ? `Zuletzt am ${new Date(settings.lastBackup).toLocaleDateString("de-DE")}` : "Noch kein Backup"}>Backup sichern</Line>
          <Line onClick={() => file.current?.click()}>Backup einspielen</Line>
          <Line onClick={async () => shareFile(`tagebuch-${todayISO()}.csv`, "text/csv", toCsv(await db.entries.orderBy("date").toArray()))}>Tagebuch als CSV</Line>
          <Line className="text-destructive" onClick={() => setConfirm({ title: "Wirklich alles löschen?", danger: true, text: `Tagebuch, Rezepte, Messungen und Einstellungen verschwinden endgültig von diesem Gerät. ${settings.lastBackup ? `Das letzte Backup ist vom ${day(settings.lastBackup)}.` : "Es gibt noch kein Backup."}`, action: "Alles löschen", run: wipe })}>Alle Daten löschen</Line>
        </Card>
        <input ref={file} type="file" accept=".json,application/json" hidden data-testid="backup-file" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="mt-2"><Hint>Alle Daten liegen nur auf diesem Gerät und verschwinden mit der App</Hint></div>
      </Section>
      <Section title="Weiteres">
        <Card className="divide-y py-1">
        <Fold title="US-Datenbank"><div className="grid gap-3">
          <Field label="Eigener USDA-Schlüssel, optional" value={key ?? settings.usdaKey ?? ""} onChange={(e) => setKey(e.target.value)} autoCapitalize="none" spellCheck={false} />
          <Hint>Ohne Schlüssel sind nur wenige Abfragen pro Stunde möglich. Kostenlos unter <a className="-my-3 inline-block py-3 underline underline-offset-4" href="https://fdc.nal.usda.gov/api-key-signup" target="_blank" rel="noreferrer">fdc.nal.usda.gov</a>. Er wird nicht ins Backup geschrieben.</Hint>
          <Button className="h-12" variant="secondary" disabled={key === undefined} onClick={async () => { await db.settings.update("me", { usdaKey: key?.trim() || undefined }); setKey(undefined); toast("Schlüssel gespeichert"); }}>Schlüssel speichern</Button>
        </div></Fold>
        <Fold title="Quellen und Datenschutz"><div className="grid gap-2 text-sm leading-5 text-muted-foreground">
          <p>Produkte: <a className="underline underline-offset-4" href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, Datenbank unter der Open Database License, Bilder unter CC BY-SA</p>
          <p>Grundnahrungsmittel: Max Rubner-Institut (2025): <a className="underline underline-offset-4" href="https://doi.org/10.25826/Data20251217-134202-0" target="_blank" rel="noreferrer">Bundeslebensmittelschlüssel (BLS), Version 4.0</a>, CC BY 4.0, Auswahl der Nährstoffe und Einheiten angepasst</p>
          <p>US-Lebensmittel: U.S. Department of Agriculture, FoodData Central</p>
          <p>Suchbegriffe und Barcodes gehen an diese Datenbanken. Fotos samt Angabe und Texte, die die App nicht selbst lesen kann, gehen an den gewählten KI-Anbieter, bei einem Fehler automatisch an den nächsten eingerichteten. Dein Tagebuch und deine Messwerte werden nicht übertragen.</p>
          <p>Gestaltung nach „unslop“ von Damir Sokolovsky, CC BY 4.0</p>
        </div></Fold>
        </Card>
      </Section>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(undefined)}>
        <AlertDialogContent className="glass [--glass-fill:0.86] max-w-[calc(100vw-2rem)] rounded-2xl sm:max-w-md">
          <AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription>{confirm?.text}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter className="gap-2"><AlertDialogCancel className="h-12">Abbrechen</AlertDialogCancel><AlertDialogAction className={cn("h-12", confirm?.danger && "bg-destructive text-destructive-foreground")} onClick={() => void confirm?.run().catch(() => toast.error("Das hat nicht geklappt, deine Daten sind unverändert"))}>{confirm?.action}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}
