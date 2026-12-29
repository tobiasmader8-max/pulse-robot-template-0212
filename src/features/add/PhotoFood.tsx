import { useEffect, useRef, useState } from "react";
import { Camera, ImageUp, LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, Field, Hint, NoticeEmpty, TILE } from "@/components/kit";
import { ItemRows, toRows, type Row } from "@/components/ItemRows";
import { Button } from "@/components/ui/button";
import { AI, AiError, aiErrorText, aiOrder, estimateAny, toJpeg, type AiFailure, type AiId } from "@/lib/ai";
import { takePhoto } from "@/lib/photo-inbox";
import { useSettings, type Item } from "@/lib/db";

/** Zeigt, dass die Anfrage noch läuft. Die Sekunden liest der Screenreader nicht vor. */
function Waiting({ label }: { label: string }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setS((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-needle motion-reduce:animate-none" strokeWidth={1.5} />
      <span className="flex-1">{label} schätzt die Nährwerte</span>
      <span aria-hidden className="tabular-nums">{s} s</span>
    </p>
  );
}

export function PhotoFood({ onAdd }: { onAdd: (items: Item[]) => Promise<unknown> }) {
  const settings = useSettings();
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const run = useRef<AbortController>();
  const [photo, setPhoto] = useState<string>();
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<Row[]>();
  const [busy, setBusy] = useState<AiId>();
  const [sent, setSent] = useState("");
  const [failed, setFailed] = useState<AiFailure[]>([]);
  const [by, setBy] = useState<AiId>();
  const [error, setError] = useState<unknown>();
  useEffect(() => () => run.current?.abort(), []);
  const start = useRef<(f: File) => void>();
  const ready = !!settings;
  useEffect(() => {
    const f = ready && start.current ? takePhoto() : undefined;
    if (f) start.current!(f);
  }, [ready]);

  if (!settings) return null;
  const ai = settings.ai;
  if (!ai || !aiOrder(ai).length)
    return (
      <NoticeEmpty title="Noch kein KI-Schlüssel">
        <p>Zum Beispiel von Google Gemini oder Groq</p>
        <Button asChild className="mt-4 h-12"><Link to="/settings?ki=1">Schlüssel eintragen</Link></Button>
      </NoticeEmpty>
    );

  const analyse = async (image: string) => {
    run.current?.abort();
    const ctrl = (run.current = new AbortController());
    setError(undefined);
    setFailed([]);
    setBy(undefined);
    setSent(note.trim());
    try {
      const res = await estimateAny(ai, { jpeg: image.slice(image.indexOf(",") + 1), note }, ctrl.signal, setBusy);
      if (ctrl.signal.aborted) return;
      setFailed(res.failed);
      setBy(res.id);
      if (res.items) setRows(toRows(res.items));
    } catch (e) {
      if (!ctrl.signal.aborted) setError(e);
    } finally {
      if (!ctrl.signal.aborted) setBusy(undefined);
    }
  };
  const take = async (f?: File) => {
    if (!f) return;
    setRows(undefined);
    setError(undefined);
    setFailed([]);
    setBy(undefined);
    try {
      const image = await toJpeg(f);
      setPhoto(image);
      await analyse(image);
    } catch (e) {
      setError(e);
    }
  };
  const cancel = () => {
    run.current?.abort();
    setBusy(undefined);
  };
  start.current = (f) => void take(f);

  return (
    <div className="grid gap-3">
      {photo && <img src={photo} alt="Dein Foto" className="max-h-72 w-full rounded-2xl object-cover" />}
      <div aria-live="polite">
        {busy && <Waiting key={busy} label={AI[busy].label} />}
        {!busy && error !== undefined && (
          <Hint tone="warn">{aiErrorText(error)}</Hint>
        )}
        {!busy && by && failed.length > 0 && <Hint>Geschätzt von {AI[by].label}</Hint>}
        {!busy && failed.map((f) => (
          <div key={f.id} className="mt-2">
            <Hint tone={by ? undefined : "warn"}>{AI[f.id].label}: {aiErrorText(f.error)}</Hint>
            {!by && f.error instanceof AiError && f.error.detail && <p className="mt-1 break-words text-sm text-muted-foreground">{f.error.detail}</p>}
          </div>
        ))}
        {!busy && rows?.length === 0 && <NoticeEmpty title="Kein Essen erkannt" />}
      </div>

      {!busy && !!rows?.length && <ItemRows rows={rows} setRows={(c) => setRows((old) => c(old ?? []))} note="geschätzt" onAdd={onAdd} />}

      <Card className="grid gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Button className={TILE} variant={photo ? "secondary" : "default"} disabled={!!busy} onClick={() => camera.current?.click()}><Camera strokeWidth={1.5} />{photo ? "Neues Foto" : "Foto aufnehmen"}</Button>
        <Button className={TILE} variant="secondary" disabled={!!busy} onClick={() => library.current?.click()}><ImageUp strokeWidth={1.5} />Foto wählen</Button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={library} type="file" accept="image/*" hidden data-testid="food-image" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      <Field label="Angabe zum Essen, optional" placeholder="200 g Reis, in Butter gebraten" value={note} onChange={(e) => setNote(e.target.value)} />
      {photo && !busy && <Button variant="secondary" className="h-12" onClick={() => void analyse(photo)}>{rows ? "Neu schätzen" : "Schätzen"}</Button>}
      {photo && busy && note.trim() !== sent && <Button className="h-12" onClick={() => void analyse(photo)}>Mit dieser Angabe schätzen</Button>}
      {busy && <Button variant="secondary" className="h-12" onClick={cancel}>Abbrechen</Button>}
      </Card>
    </div>
  );
}
