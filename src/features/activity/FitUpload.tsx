import { useEffect, useRef, useState } from "react";
import { ClipboardPaste, FileUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card, Hint, NumField, TILE } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { db, setDay, type Activity } from "@/lib/db";
import { replacedBy } from "@/lib/bridge";
import { fmt } from "@/lib/nutrition";
import { activeKcal, fileFromText, readTrainings } from "@/lib/fit";

type Row = Omit<Activity, "kcal"> & { kcal: number | undefined; info: string };

/** Training aus FIT-Dateien. Danach richtet sich das Tagesziel nach dem Verbrauch statt nach der Tagesart. */
export function FitUpload({ weight, today }: { weight: number; today: string }) {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);

  const read = async (files: File[]) => {
    const found: Row[] = [], bad: string[] = [];
    for (const f of files) {
      try {
        const list = await readTrainings(f);
        if (!list.length) bad.push(f.name);
        // Gleiche Startzeit, gleiches Training: erneutes Hochladen zählt nicht doppelt.
        for (const t of list) found.push({ id: `fit:${t.start}`, date: t.date, name: t.name, minutes: t.minutes, kcal: activeKcal(t, weight), createdAt: t.start, fit: true, info: t.kcal === undefined ? "Die Datei enthält keine Kalorien" : `Laut Datei ${fmt(t.kcal)} kcal${t.cut ? `, davon ${fmt(t.cut, 1)} % abgezogen` : ""}` });
      } catch {
        bad.push(f.name);
      }
    }
    setRows([...new Map(found.map((r) => [r.id, r])).values()].sort((a, b) => a.createdAt - b.createdAt));
    if (found.length) setHelp(false);
    setError(bad.length ? `Kein Training gefunden in ${bad.join(", ")}` : "");
  };
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    // Am Computer kommen kopierte Dateien mit Strg+V an, auf dem iPhone nicht.
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length) return;
      e.preventDefault();
      void latest.current(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);
  const paste = async () => {
    setError("");
    const file = fileFromText(await navigator.clipboard.readText().catch(() => ""));
    if (file) await read([file]);
    else setHelp(true);
  };
  const ready = rows.filter((r): r is Row & { kcal: number } => !!r.kcal && r.kcal <= 10_000);
  const save = async () => {
    const dates = [...new Set(ready.map((r) => r.date))];
    await db.transaction("rw", db.activities, db.days, async () => {
      // Die FIT-Datei ersetzt dasselbe Training aus Pulswerk.
      await db.activities.bulkDelete(replacedBy(ready, await db.activities.where("date").anyOf(dates).toArray()));
      await db.activities.bulkPut(ready.map(({ info: _, ...a }) => a));
      for (const date of dates) await setDay(date, { type: "fit" });
    });
    toast(ready.length === 1 ? `${ready[0].name} eingetragen, Tagesziel berechnet` : `${ready.length} Trainings eingetragen, Tagesziele berechnet`);
    const last = dates[dates.length - 1];
    navigate(last === today ? "/" : `/?date=${last}`, { replace: true });
  };

  return (
    <Card className="mb-3 grid gap-3">
      <div className="grid grid-cols-2 gap-2">
      <Button variant="secondary" className={TILE} onClick={() => input.current?.click()}><FileUp strokeWidth={1.5} />FIT-Datei hochladen</Button>
      <Button variant="secondary" className={TILE} onClick={() => void paste()}><ClipboardPaste strokeWidth={1.5} />Aus Zwischenablage</Button>
      </div>
      {help && (
        <div role="status" className="grid gap-2 text-sm">
          <p className="font-medium">Keine FIT-Datei in der Zwischenablage</p>
          <p className="text-muted-foreground">Das iPhone gibt kopierte Dateien nicht an Webseiten weiter, nur Text. Mit einem eigenen Kurzbefehl geht es trotzdem:</p>
          <ol className="grid list-decimal gap-1 pl-5 text-muted-foreground">
            <li>In der App „Kurzbefehle“ einen neuen anlegen und in den Details „Im Share-Sheet anzeigen“ einschalten</li>
            <li>Die Aktion „Base64“ zum Codieren der Eingabe hinzufügen</li>
            <li>Die Aktion „In die Zwischenablage kopieren“ hinzufügen</li>
          </ol>
          <p className="text-muted-foreground">Danach die FIT-Datei teilen, den Kurzbefehl wählen und hier wieder auf „Aus Zwischenablage“ tippen.</p>
        </div>
      )}
      <input ref={input} type="file" multiple hidden data-testid="fit-file" onChange={(e) => { void read([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {error && <Hint tone="warn">{error}</Hint>}
      {rows.map((r) => (
        <div key={r.id} className="border-t pt-3">
          <p className="font-medium">{r.name}</p>
          <p className="mb-2 text-sm text-muted-foreground">{formatDate(r.date)}, {r.minutes} Minuten<br />{r.info}</p>
          <NumField label="Verbrannt, ohne Ruheverbrauch" suffix="kcal" max={10_000} value={r.kcal} onValue={(kcal) => setRows((old) => old.map((x) => (x.id === r.id ? { ...x, kcal } : x)))} />
        </div>
      ))}
      {rows.length > 0 && <Button className="h-12 text-base" disabled={ready.length !== rows.length} onClick={() => void save()}>Training übernehmen</Button>}
      <Hint>Das Tagesziel wird dann berechnet: Pausetag plus verbrannte Kalorien, als Kohlenhydrate</Hint>
    </Card>
  );
}
