import { useEffect, useRef, useState } from "react";
import { ClipboardPaste } from "lucide-react";
import { Card, Hint, NoticeEmpty } from "@/components/kit";
import { ItemRows, toRows, type Row } from "@/components/ItemRows";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AI, aiErrorText, aiOrder, estimateAny, type AiFailure, type AiId } from "@/lib/ai";
import { useSettings, type Item } from "@/lib/db";
import { parseText } from "@/lib/paste";

/** Übernimmt die Antwort eines Chats. Liest sie auf dem Gerät; nur wenn das nichts ergibt, hilft der KI-Anbieter. */
export function PasteFood({ onAdd }: { onAdd: (items: Item[]) => Promise<unknown> }) {
  const settings = useSettings();
  const run = useRef<AbortController>();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<AiId>();
  const [failed, setFailed] = useState<AiFailure[]>([]);
  const [denied, setDenied] = useState(false);
  useEffect(() => () => run.current?.abort(), []);

  if (!settings) return null;
  const ai = settings.ai, canAsk = aiOrder(ai).length > 0;

  const ask = async (t: string) => {
    run.current?.abort();
    const ctrl = (run.current = new AbortController());
    setFailed([]);
    try {
      const res = await estimateAny(ai!, { text: t }, ctrl.signal, setBusy);
      if (ctrl.signal.aborted) return;
      setFailed(res.items ? [] : res.failed);
      if (res.items) setRows(toRows(res.items));
      setBusy(undefined);
    } catch {
      // Abgebrochen, weil inzwischen ein anderer Text da ist
    }
  };
  const take = (t: string, pasted: boolean) => {
    run.current?.abort();
    setBusy(undefined);
    setFailed([]);
    setDenied(false);
    setText(t);
    const found = parseText(t);
    setRows(toRows(found));
    if (pasted && !found.length && canAsk && t.trim()) void ask(t);
  };
  const clipboard = async () => {
    try {
      take(await navigator.clipboard.readText(), true);
    } catch {
      setDenied(true);
    }
  };

  return (
    <div className="grid gap-3">
      <Card className="grid gap-3">
      <Button className="h-12 px-2 text-base" onClick={() => void clipboard()}><ClipboardPaste strokeWidth={1.5} />Aus Zwischenablage einfügen</Button>
      {denied && <Hint tone="warn">Die Zwischenablage ist nicht lesbar. Halte das Textfeld gedrückt und tippe auf „Einsetzen“.</Hint>}
      <label className="block"><span className="mb-1 block text-sm text-muted-foreground">Antwort mit Nährwerten</span>
        <Textarea value={text} rows={rows.length ? 3 : 7} spellCheck={false} className="rounded-lg bg-card text-base"
          onPaste={(e) => {
            // Nur wenn das Feld leer ist, ersetzt das Einfügen den ganzen Text.
            const t = e.clipboardData.getData("text/plain");
            if (!text.trim() && t) { e.preventDefault(); take(t, true); }
          }}
          onChange={(e) => take(e.target.value, false)} />
      </label>
      </Card>
      <div aria-live="polite">
        {busy && <Hint>{AI[busy].label} liest den Text</Hint>}
        {!busy && text.trim() && !rows.length && !failed.length && <NoticeEmpty title="Keine Nährwerte erkannt">{canAsk ? undefined : <p>Der Text braucht zum Beispiel „650 kcal“ und „30 g Eiweiß“</p>}</NoticeEmpty>}
        {failed.map((f) => <div key={f.id} className="mt-2"><Hint tone="warn">{AI[f.id].label}: {aiErrorText(f.error)}</Hint></div>)}
      </div>
      {!busy && rows.length > 0 && <ItemRows rows={rows} setRows={(c) => setRows(c)} note="erkannt" onAdd={onAdd} />}
      {!busy && canAsk && text.trim() && <Button variant="secondary" className="h-12" onClick={() => void ask(text)}>Mit KI auslesen</Button>}
      {canAsk && <Hint>Erkennt die App im eingefügten Text nichts, geht er an deinen KI-Anbieter</Hint>}
    </div>
  );
}
