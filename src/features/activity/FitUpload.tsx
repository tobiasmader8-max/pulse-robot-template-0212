import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ClipboardPaste, FileUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card, Hint, NumField } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { db, type Activity } from "@/lib/db";
import { fmt } from "@/lib/nutrition";
import { activeKcal, readTrainings, REDUCTION } from "@/lib/fit";

type Row = Omit<Activity, "kcal"> & { kcal: number | undefined; info: string };

/** Training aus FIT-Dateien. Danach richtet sich das Tagesziel nach dem Verbrauch statt nach der Tagesart. */
export function FitUpload({ weight, today }: { weight: number; today: string }) {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const field = useRef<HTMLDivElement>(null);
  const [pasting, setPasting] = useState(false);

  const read = async (files: File[]) => {
    const found: Row[] = [], bad: string[] = [];
    for (const f of files) {
      try {
        const list = await readTrainings(f);
        if (!list.length) bad.push(f.name);
        // Gleiche Startzeit, gleiches Training: erneutes Hochladen zählt nicht doppelt.
        for (const t of list) found.push({ id: `fit:${t.start}`, date: t.date, name: t.name, minutes: t.minutes, kcal: activeKcal(t, weight), createdAt: t.start, fit: true, info: t.kcal === undefined ? "Die Datei enthält keine Kalorien" : `Laut Datei ${fmt(t.kcal)} kcal${t.reduced ? `, um ${REDUCTION} % gesenkt` : ""}` });
      } catch {
        bad.push(f.name);
      }
    }
    setRows([...new Map(found.map((r) => [r.id, r])).values()].sort((a, b) => a.createdAt - b.createdAt));
    if (found.length) setPasting(false);
    setError(bad.length ? `Kein Training gefunden in ${bad.join(", ")}` : "");
  };
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])], here = !!field.current?.contains(e.target as Node);
      if (files.length || here) e.preventDefault();
      if (files.length) void latest.current(files);
      else if (here) setError("In der Zwischenablage ist keine Datei");
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);
  /** Kopierte Dateien gibt Safari nur über ein Einfügen-Ereignis heraus, nicht über navigator.clipboard. */
  const paste = () => {
    flushSync(() => { setPasting(true); setError(""); });
    field.current?.focus();
    document.execCommand("paste");
  };
  const ready = rows.filter((r): r is Row & { kcal: number } => !!r.kcal && r.kcal <= 10_000);
  const save = async () => {
    const dates = [...new Set(ready.map((r) => r.date))];
    await db.transaction("rw", db.activities, db.days, async () => {
      await db.activities.bulkPut(ready.map(({ info: _, ...a }) => a));
      await db.days.bulkPut(dates.map((date) => ({ date, type: "fit" as const })));
    });
    toast(ready.length === 1 ? `${ready[0].name} eingetragen, Tagesziel berechnet` : `${ready.length} Trainings eingetragen, Tagesziele berechnet`);
    const last = dates[dates.length - 1];
    navigate(last === today ? "/" : `/?date=${last}`);
  };

  return (
    <Card className="mb-4 grid gap-3">
      <Button variant="secondary" className="h-12" onClick={() => input.current?.click()}><FileUp strokeWidth={1.5} />FIT-Datei hochladen</Button>
      <Button variant="secondary" className="h-12" onClick={paste}><ClipboardPaste strokeWidth={1.5} />Aus Zwischenablage</Button>
      {pasting && (
        <div>
          <p id="fit-paste" className="mb-1 text-sm text-muted-foreground">Feld gedrückt halten und „Einsetzen“ wählen</p>
          <div ref={field} contentEditable suppressContentEditableWarning inputMode="none" role="textbox" aria-labelledby="fit-paste" onInput={(e) => { e.currentTarget.textContent = ""; }}
            className="h-12 select-text overflow-hidden rounded-lg border border-dashed border-input bg-card px-3 py-3 text-base" />
        </div>
      )}
      <input ref={input} type="file" multiple hidden data-testid="fit-file" onChange={(e) => { void read([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {error && <Hint tone="warn">{error}</Hint>}
      {rows.map((r) => (
        <div key={r.id} className="border-t pt-3">
          <p className="font-medium">{r.name}</p>
          <p className="mb-2 text-sm text-muted-foreground">{formatDate(r.date)}, {r.minutes} Minuten<br />{r.info}</p>
          <NumField label="Verbrannt, ohne Ruheverbrauch" suffix="kcal" value={r.kcal} onValue={(kcal) => setRows((old) => old.map((x) => (x.id === r.id ? { ...x, kcal } : x)))} />
        </div>
      ))}
      {rows.length > 0 && <Button className="h-12 text-base" disabled={ready.length !== rows.length} onClick={() => void save()}>Training übernehmen</Button>}
      <Hint>Das Tagesziel wird dann berechnet: Pausetag plus verbrannte Kalorien, als Kohlenhydrate</Hint>
    </Card>
  );
}
