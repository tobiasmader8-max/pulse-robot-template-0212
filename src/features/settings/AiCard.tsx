import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Card, Field, Hint, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { AI, AI_IDS, AiError, aiErrorText, loadModels, type AiConfig, type AiId, type AiModel } from "@/lib/ai";
import { db } from "@/lib/db";

function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-muted-foreground">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

const saveAi = (change: (c: AiConfig) => AiConfig) => db.transaction("rw", db.settings, async () => {
  const s = await db.settings.get("me");
  await db.settings.update("me", { ai: change(s?.ai ?? { keys: {} }) });
});

export function AiCard({ ai }: { ai?: AiConfig }) {
  const [id, setId] = useState<AiId>(ai?.active ?? "gemini");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [models, setModels] = useState<Partial<Record<AiId, AiModel[]>>>({});
  const saved = ai?.keys[id];
  const savedKey = saved?.key;

  useEffect(() => {
    if (!savedKey) return;
    const ctrl = new AbortController();
    loadModels(id, savedKey, ctrl.signal).then((m) => setModels((old) => ({ ...old, [id]: m })), (e) => { if (!ctrl.signal.aborted) setError(e); });
    return () => ctrl.abort();
  }, [id, savedKey]);

  const choose = (next: AiId) => {
    setId(next);
    setKey("");
    setError(undefined);
    if (ai?.keys[next]) void saveAi((c) => ({ ...c, active: next }));
  };
  const add = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const k = key.trim();
      const list = await loadModels(id, k);
      setModels((old) => ({ ...old, [id]: list }));
      await saveAi((c) => ({ active: id, keys: { ...c.keys, [id]: { key: k, model: list[0].id } } }));
      setKey("");
      toast(`${AI[id].label} ist bereit`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = () => saveAi((c) => {
    const keys = { ...c.keys };
    delete keys[id];
    return { active: AI_IDS.find((x) => keys[x]), keys };
  });

  const list = models[id] ?? [];
  return (
    <Card className="grid gap-3">
      <Select<AiId> label="Anbieter" value={id} onChange={choose} options={AI_IDS.map((x) => ({ value: x, label: AI[x].label + (ai?.keys[x] ? ", eingerichtet" : "") }))} />
      {saved ? (
        <>
          <Select label="Modell" value={saved.model} onChange={(model) => void saveAi((c) => ({ ...c, keys: { ...c.keys, [id]: { ...saved, model } } }))}
            options={(list.some((m) => m.id === saved.model) ? list : [{ id: saved.model, label: saved.model }, ...list]).map((m) => ({ value: m.id, label: m.label }))} />
          <TextButton className="justify-self-start" onClick={() => void remove()}>Schlüssel entfernen</TextButton>
        </>
      ) : (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <Field label={`API-Schlüssel für ${AI[id].label}`} type="password" autoCapitalize="none" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} />
          <Hint>Schlüssel erstellen: <a className="underline underline-offset-4" href={AI[id].keyUrl} target="_blank" rel="noreferrer">{new URL(AI[id].keyUrl).host}</a></Hint>
          <Button type="submit" className="h-12" disabled={busy || !key.trim()}>{busy ? "Wird geprüft" : "Prüfen und speichern"}</Button>
        </form>
      )}
      {error !== undefined && <div><Hint tone="warn">{aiErrorText(error)}</Hint>{error instanceof AiError && error.detail && <p className="mt-1 break-words text-sm text-muted-foreground">{error.detail}</p>}</div>}
      <Hint>Schlüssel bleiben auf diesem Gerät und kommen nicht ins Backup. Fotos gehen an den gewählten Anbieter. Klappt es dort nicht, gehen sie automatisch an den nächsten eingerichteten.</Hint>
    </Card>
  );
}
