import { useEffect, useRef, useState } from "react";
import { Camera, ImageUp, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, Field, Hint, NoticeEmpty, NumField } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { AI, AiError, aiErrorText, aiOrder, estimateAny, toJpeg, type AiFailure, type AiId } from "@/lib/ai";
import { newId, useSettings, type Item } from "@/lib/db";
import { fmt, nutrientsOf, sum } from "@/lib/nutrition";

type Row = Omit<Item, "amount"> & { id: string; amount: number | undefined };

export function PhotoFood({ onAdd }: { onAdd: (items: Item[]) => Promise<unknown> }) {
  const settings = useSettings();
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const run = useRef<AbortController>();
  const [photo, setPhoto] = useState<string>();
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<Row[]>();
  const [busy, setBusy] = useState<AiId>();
  const [failed, setFailed] = useState<AiFailure[]>([]);
  const [by, setBy] = useState<AiId>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();
  useEffect(() => () => run.current?.abort(), []);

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
    try {
      const res = await estimateAny(ai, image.slice(image.indexOf(",") + 1), note, ctrl.signal, setBusy);
      if (ctrl.signal.aborted) return;
      setFailed(res.failed);
      setBy(res.id);
      if (res.items) setRows(res.items.map((i) => ({ ...i, id: newId() })));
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
  const valid = (rows ?? []).filter((r): r is Row & { amount: number } => !!r.amount);
  const total = sum(valid.map(nutrientsOf)).total;
  const change = (id: string, x: Partial<Row>) => setRows((old) => old?.map((r) => (r.id === id ? { ...r, ...x } : r)));

  return (
    <div className="grid gap-3">
      {photo && <img src={photo} alt="Dein Foto" className="max-h-72 w-full rounded-2xl object-cover" />}
      <div className="flex gap-2">
        <Button className="h-12 flex-1" variant={photo ? "secondary" : "default"} disabled={!!busy} onClick={() => camera.current?.click()}><Camera strokeWidth={1.5} />{photo ? "Neues Foto" : "Foto aufnehmen"}</Button>
        <Button className="h-12 flex-1" variant="secondary" disabled={!!busy} onClick={() => library.current?.click()}><ImageUp strokeWidth={1.5} />Foto wählen</Button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={library} type="file" accept="image/*" hidden data-testid="food-image" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      <Field label="Angabe zum Essen, optional" placeholder="200 g Reis, in Butter gebraten" value={note} onChange={(e) => setNote(e.target.value)} />
      {photo && !busy && <Button variant="secondary" className="h-12" onClick={() => void analyse(photo)}>{rows ? "Neu schätzen" : "Schätzen"}</Button>}

      <div aria-live="polite">
        {busy && <Hint>{AI[busy].label} schätzt die Nährwerte</Hint>}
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

      {!busy && !!rows?.length && (
        <>
          <ul className="grid gap-3">
            {rows.map((r) => {
              const n = r.amount ? nutrientsOf({ ...r, amount: r.amount }) : undefined;
              return (
                <li key={r.id}>
                  <Card>
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1"><Field label="Name" value={r.name} onChange={(e) => change(r.id, { name: e.target.value })} /></div>
                      <div className="w-28"><NumField label="Menge" suffix="g" className="pr-8" value={r.amount} onValue={(amount) => change(r.id, { amount })} /></div>
                      <button type="button" aria-label={`${r.name} entfernen`} className="-mr-2 grid size-12 shrink-0 place-items-center text-muted-foreground" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}><Trash2 className="size-5" strokeWidth={1.5} /></button>
                    </div>
                    <p className="mt-2 text-sm tabular-nums text-muted-foreground">
                      {n?.kcal === undefined ? "keine Kalorienangabe" : `${fmt(n.kcal)} kcal`}, KH {fmt(n?.carbs ?? 0)} g, Eiweiß {fmt(n?.protein ?? 0)} g, Fett {fmt(n?.fat ?? 0)} g
                    </p>
                  </Card>
                </li>
              );
            })}
          </ul>
          <p className="text-2xl font-semibold tabular-nums">{fmt(total.kcal ?? 0)} <span className="text-base font-normal text-muted-foreground">kcal geschätzt</span></p>
          <Button className="h-12 text-base" disabled={saving || valid.length !== rows.length} onClick={async () => {
            setSaving(true);
            try {
              await onAdd(valid.map(({ id: _, ...r }) => ({ ...r, name: r.name.trim() || "Foto-Eintrag" })));
            } finally {
              setSaving(false);
            }
          }}>Eintragen</Button>
        </>
      )}
    </div>
  );
}
