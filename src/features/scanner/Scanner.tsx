import { useContext, useEffect, useRef, useState } from "react";
import { CoveredContext } from "@/components/sheet";
import { Flashlight, ImageUp } from "lucide-react";
import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import { Field, Hint, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { normalizeBarcode } from "@/lib/barcode";
import { cn } from "@/lib/utils";

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) } });

const makeDetector = () => new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
const firstCode = async (d: BarcodeDetector, src: HTMLVideoElement | Blob) => {
  for (const hit of await d.detect(src)) {
    const code = normalizeBarcode(hit.rawValue, hit.format);
    if (code) return code;
  }
};

const cameraError = (e: unknown) => {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Die Kamera ist nicht freigegeben. Du kannst sie in den iPhone-Einstellungen unter Apps, Safari, Kamera erlauben.";
  if (name === "NotReadableError") return "Die Kamera wird gerade von einer anderen App benutzt.";
  return "Auf diesem Gerät ist keine Kamera verfügbar.";
};

export default function Scanner({ onCode, busy }: { onCode: (code: string) => void; busy: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const track = useRef<MediaStreamTrack>();
  const emit = useRef(onCode);
  emit.current = onCode;
  const [error, setError] = useState<string>();
  const [torch, setTorch] = useState<boolean>();
  const [manual, setManual] = useState("");
  const [note, setNote] = useState<string>();

  const [attempt, setAttempt] = useState(0);
  /** Das gerade erkannte Produkt liegt nach dem Eintragen oft noch im Bild und soll sich nicht gleich wieder öffnen. */
  const seen = useRef<{ code: string; gone: number }>();

  const covered = useContext(CoveredContext);
  useEffect(() => {
    if (busy || covered) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = undefined; window.clearTimeout(timer); };
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (stopped || document.hidden) return s.getTracks().forEach((t) => t.stop());
        stop();
        stream = s;
        track.current = s.getVideoTracks()[0];
        const caps = track.current.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorch(caps?.torch ? false : undefined);
        setError(undefined);
        const el = video.current!;
        el.srcObject = s;
        await el.play().catch(() => undefined);
        const detector = makeDetector();
        let last: string | undefined;
        const tick = async () => {
          if (stopped || stream !== s) return;
          try {
            const code = el.readyState >= 2 ? await firstCode(detector, el) : undefined;
            if (stopped || stream !== s) return;
            if (seen.current) {
              if (code === seen.current.code) seen.current.gone = 0;
              else if (code || ++seen.current.gone > 8) seen.current = undefined;
            }
            if (code && code === seen.current?.code) { timer = window.setTimeout(tick, 120); return; }
            // Zwei gleiche Lesungen in Folge, damit ein Lesefehler kein falsches Produkt öffnet.
            if (code && code === last) { navigator.vibrate?.(40); seen.current = { code, gone: 0 }; return emit.current(code); }
            last = code ?? last;
          } catch {
            setError("Die Barcode-Erkennung konnte nicht geladen werden. Tippe die Nummer unten ein.");
            return stop();
          }
          timer = window.setTimeout(tick, 120);
        };
        void tick();
      } catch (e) {
        stop();
        if (!stopped) setError(cameraError(e));
      }
    };
    // iOS hält das Kamerabild nach einem App-Wechsel an, deshalb neu starten.
    const onVisibility = () => (document.hidden ? stop() : void start());
    document.addEventListener("visibilitychange", onVisibility);
    void start();
    return () => { stopped = true; document.removeEventListener("visibilitychange", onVisibility); stop(); };
  }, [busy, covered, attempt]);

  const fromImage = async (f?: File) => {
    if (!f) return;
    setNote("Foto wird gelesen");
    const code = await firstCode(makeDetector(), f).catch(() => undefined);
    setNote(code ? undefined : "Auf dem Foto ist kein Barcode erkennbar");
    if (code) onCode(code);
  };

  return (
    <div>
      {error && (
        <div className="grid justify-items-start gap-1">
          <Hint tone="warn">{error}</Hint>
          <TextButton className="mx-0 pl-3.5" onClick={() => setAttempt((n) => n + 1)}>Noch einmal versuchen</TextButton>
        </div>
      )}
      {/* Bleibt auch bei einem Fehler bestehen, damit die Kamera danach wieder ein Ziel hat. */}
        <div className={cn("relative overflow-hidden rounded-2xl bg-black", error && "hidden")}>
          <video ref={video} playsInline muted aria-label="Kamerabild" className="aspect-[4/3] w-full object-cover" />
          <div aria-hidden className="pointer-events-none absolute inset-x-8 inset-y-1/4 rounded-lg border-2 border-white/80" />
          <p role="status" className="absolute inset-x-0 bottom-0 bg-black/60 p-2 text-center text-sm text-white">{busy ? "Produkt wird gesucht" : "Barcode in den Rahmen halten"}</p>
        </div>
      <div className="mt-3 flex gap-2">
        {torch !== undefined && !error && (
          <Button variant="secondary" className="h-11 flex-1" aria-pressed={torch} onClick={() =>
            void track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch), () => setTorch(undefined))}>
            <Flashlight strokeWidth={1.5} />{torch ? "Licht aus" : "Licht an"}
          </Button>
        )}
        <Button variant="secondary" className="h-11 flex-1" onClick={() => file.current?.click()}><ImageUp strokeWidth={1.5} />Foto wählen</Button>
        <input ref={file} type="file" accept="image/*" hidden data-testid="barcode-image" onChange={(e) => { void fromImage(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <form className="mt-4 flex items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        const code = normalizeBarcode(manual);
        setNote(code ? undefined : "Diese Nummer stimmt nicht. Prüfe die Ziffern unter dem Strichcode.");
        if (code) onCode(code);
      }}>
        <div className="flex-1"><Field label="Oder Nummer eintippen" inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)} /></div>
        <Button type="submit" className="h-12" disabled={busy || !manual}>Suchen</Button>
      </form>
      <div role="status" className="mt-2 text-sm">{note}</div>
    </div>
  );
}
