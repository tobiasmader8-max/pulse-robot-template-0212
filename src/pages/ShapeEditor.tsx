import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, FileUp, Sparkles, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { contains, detectHolds, growHold, loadBitmap, parseSvgShapes, type Bitmap, type Polygon } from "@/lib/detect";
import { errorMessage } from "@/lib/holds";
import { findHolds, outlineAt, prepare, samSupported, type SamProgress } from "@/lib/sam";
import { buildShapesSvg, download } from "@/lib/svg";
import type { HoldShape } from "@/lib/types";
import { useLockScroll } from "@/hooks/useLockScroll";
import { Slider } from "@/components/ui/slider";
import Spinner from "@/components/Spinner";
import WallCanvas from "@/components/WallCanvas";

const newId = () => crypto.randomUUID().slice(0, 13);
const TOOL = "glass flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[15px] font-medium text-primary";

function progressText(p: SamProgress | null) {
  if (!p) return "Wird vorbereitet…";
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  if (p.stage === "download") return `KI-Modell wird geladen (einmalig, 45 MB) · ${pct} %`;
  if (p.stage === "encode") return "Foto wird analysiert…";
  return `Griffe werden gesucht · ${pct} %`;
}

/** Review and correct the hold outlines of a wall: detect them with SAM, fix by tapping, or edit as SVG. */
export default function ShapeEditor() {
  const { wallId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useLockScroll();

  const wall = useQuery({ queryKey: ["wall-shapes", wallId], queryFn: () => api.getWallShapes(wallId) });
  const [shapes, setShapes] = useState<HoldShape[]>([]);
  const [history, setHistory] = useState<HoldShape[][]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [sensitivity, setSensitivity] = useState(0.5);
  const [panel, setPanel] = useState<"detect" | "svg" | null>(null);
  const [running, setRunning] = useState<SamProgress | null | false>(false);
  const [tapping, setTapping] = useState(false);
  const [saving, setSaving] = useState(false);
  const bitmap = useRef<Bitmap | null>(null);
  const loaded = useRef(false);
  const shapesRef = useRef(shapes);
  shapesRef.current = shapes;

  const change = (next: HoldShape[]) => {
    setHistory((h) => [...h.slice(-29), shapesRef.current]);
    setShapes(next);
  };

  const detect = async (url: string, level: number) => {
    setRunning(null);
    setSelected(null);
    try {
      const polygons = await findHolds(url, level, (p) => setRunning({ ...p }));
      change(polygons.map((pts) => ({ id: newId(), pts })));
      toast.success(`${polygons.length} Griffe erkannt – bitte prüfen und ergänzen`);
    } catch (err) {
      // Devices that cannot run the model (old browser, too little memory) get the simple colour-based detection.
      const fallback = bitmap.current ?? (await loadBitmap(url).catch(() => null));
      if (fallback) {
        const polygons = detectHolds(fallback, level);
        change(polygons.map((pts) => ({ id: newId(), pts })));
        toast(`KI nicht verfügbar (${errorMessage(err)}). Einfache Erkennung verwendet: ${polygons.length} Umrisse.`, { duration: 6000 });
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    const w = wall.data;
    if (!w || loaded.current) return;
    loaded.current = true;
    setShapes(w.hold_shapes ?? []);
    // Fallback for taps when SAM is unavailable.
    loadBitmap(w.image_url)
      .then((b) => (bitmap.current = b))
      .catch(() => undefined);
    if (!samSupported() || !w.can_manage) return;
    // A wall without outlines gets detected right away; otherwise warm SAM up for precise taps.
    if (!w.hold_shapes?.length) detect(w.image_url, 0.5);
    else prepare(w.image_url).catch(() => undefined);
    // Runs once per wall; `detect` only uses state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wall.data]);

  const active = useMemo(() => new Set(selected ? [selected] : []), [selected]);

  if (wall.isLoading) return <Spinner full />;
  if (wall.error || !wall.data) return <p className="text-danger p-6 text-[15px]">{errorMessage(wall.error ?? "Wand nicht gefunden.")}</p>;
  const w = wall.data;
  if (!w.can_manage) return <p className="text-danger p-6 text-[15px]">Die Griff-Umrisse dürfen nur Admins dieser Halle bearbeiten.</p>;
  const busy = running !== false;

  const onTap = async ({ x, y }: { x: number; y: number }) => {
    if (busy || tapping) return;
    // Tapping an outline selects it (smallest wins when they overlap); tapping the wall outlines the hold there.
    const hit = shapes.filter((s) => contains(s.pts, x, y)).sort((a, b) => a.pts.length - b.pts.length)[0];
    if (hit) return setSelected((cur) => (cur === hit.id ? null : hit.id));
    setTapping(true);
    let pts: Polygon | null = null;
    try {
      if (samSupported()) pts = await outlineAt(w.image_url, x, y);
    } catch {
      // fall back to the colour-based outline below
    }
    if (!pts && bitmap.current) pts = growHold(bitmap.current, x, y);
    setTapping(false);
    if (!pts) return toast.error("Hier wurde kein Griff erkannt.");
    const shape = { id: newId(), pts };
    change([...shapesRef.current, shape]);
    setSelected(shape.id);
  };

  const removeSelected = () => {
    change(shapes.filter((s) => s.id !== selected));
    setSelected(null);
  };

  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory(history.slice(0, -1));
    setShapes(prev);
    setSelected(null);
  };

  const exportSvg = async () => {
    try {
      const svg = await buildShapesSvg(w.image_url, w.width, w.height, shapes);
      const slug = w.name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, "-").replace(/^-|-$/g, "") || "wand";
      download(svg, `${slug}-griffe.svg`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const importSvg = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = parseSvgShapes(await file.text());
      const seen = new Set<string>();
      change(
        parsed.map(({ id, pts }) => {
          const unique = id && !seen.has(id) ? id : newId();
          seen.add(unique);
          return { id: unique, pts };
        }),
      );
      setSelected(null);
      setPanel(null);
      toast.success(`${parsed.length} Umrisse aus der SVG übernommen`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.saveWallShapes(w.id, shapes);
      await queryClient.invalidateQueries({ queryKey: ["wall-shapes", w.id] });
      queryClient.invalidateQueries({ queryKey: ["wall", w.id] });
      navigate(`/wall/${w.id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
      setSaving(false);
    }
  };

  const close = () => {
    if (history.length > 0 && !window.confirm("Änderungen verwerfen?")) return;
    navigate(`/wall/${w.id}`, { replace: true });
  };

  const hint = busy
    ? progressText(running)
    : tapping
      ? "Umriss wird berechnet…"
      : selected
        ? "Umriss ausgewählt – löschen oder woanders tippen"
        : "Fehlenden Griff antippen, um ihn zu umranden. Umriss antippen zum Auswählen.";

  return (
    <div className="flex h-[100dvh] flex-col bg-[#101215]">
      <header className="material grid h-11 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-border/50 px-1 pt-[calc(env(safe-area-inset-top)+0.25rem)] [box-sizing:content-box]">
        <button onClick={close} className="flex h-11 items-center justify-self-start px-3 text-[17px] text-primary active:opacity-60">
          Abbrechen
        </button>
        <div className="min-w-0 text-center">
          <h1 className="truncate text-[17px] font-semibold leading-tight">Griffe prüfen</h1>
          <p className="tabular truncate text-[11px] leading-tight text-muted-foreground">
            {w.name} · {shapes.length} {shapes.length === 1 ? "Umriss" : "Umrisse"}
          </p>
        </div>
        <button
          onClick={save}
          disabled={saving || busy}
          className="flex h-11 items-center justify-self-end px-3 text-[17px] font-semibold text-primary active:opacity-60 disabled:opacity-35"
        >
          {saving ? "Sichert…" : "Sichern"}
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <WallCanvas
          imageUrl={w.image_url}
          placeholderUrl={w.thumb_url}
          width={w.width}
          height={w.height}
          holds={[]}
          outlines={shapes}
          activeOutlines={active}
          fill
          editable
          onTap={onTap}
        />
        {(busy || tapping) && (
          <div className="material pointer-events-none absolute left-1/2 top-3 flex w-max max-w-[92%] -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium shadow-lg">
            <Spinner className="py-0 [&_svg]:h-4 [&_svg]:w-4" />
            <span className="tabular">{busy ? progressText(running) : "Umriss wird berechnet…"}</span>
          </div>
        )}
      </div>

      <footer className="material pb-safe shrink-0 border-t border-border/50">
        {panel === "detect" ? (
          <div className="flex h-[56px] items-center gap-3 px-4">
            <span className="shrink-0 text-[13px] text-muted-foreground">Weniger</span>
            <Slider
              aria-label="Empfindlichkeit der Erkennung"
              min={0}
              max={1}
              step={0.05}
              value={[sensitivity]}
              onValueChange={([v]) => setSensitivity(v)}
              className="min-w-0 flex-1"
            />
            <span className="shrink-0 text-[13px] text-muted-foreground">Mehr</span>
            <button
              onClick={() => {
                if (shapes.length && !window.confirm("Alle Umrisse durch eine neue Erkennung ersetzen?")) return;
                setPanel(null);
                detect(w.image_url, sensitivity);
              }}
              disabled={busy}
              className="flex h-11 shrink-0 items-center px-2 text-[15px] font-semibold text-primary active:opacity-60 disabled:opacity-35"
            >
              Erkennen
            </button>
          </div>
        ) : panel === "svg" ? (
          <div className="flex h-[56px] items-center gap-2 px-3">
            <button onClick={exportSvg} disabled={busy} className={TOOL}>
              <FileDown className="h-[18px] w-[18px]" />
              Exportieren
            </button>
            <label className={`${TOOL} cursor-pointer`}>
              <FileUp className="h-[18px] w-[18px]" />
              Hochladen
              <input type="file" accept=".svg,image/svg+xml" className="sr-only" onChange={(e) => importSvg(e.target.files?.[0])} />
            </label>
            <span className="min-w-0 flex-1 text-[12px] leading-tight text-muted-foreground">Mit Foto, z. B. für Inkscape</span>
          </div>
        ) : (
          <p className="flex h-[56px] items-center justify-center px-4 text-center text-[13px] text-muted-foreground">{hint}</p>
        )}
        <div className="flex items-center gap-2 overflow-x-auto px-3 pb-2.5">
          <button
            onClick={() => setPanel((p) => (p === "detect" ? null : "detect"))}
            aria-pressed={panel === "detect"}
            disabled={busy}
            className={panel === "detect" ? TOOL.replace("glass ", "glass-prominent ").replace(" text-primary", "") : TOOL}
          >
            <Sparkles className="h-[18px] w-[18px]" />
            KI-Erkennung
          </button>
          <button
            onClick={() => setPanel((p) => (p === "svg" ? null : "svg"))}
            aria-pressed={panel === "svg"}
            className={panel === "svg" ? TOOL.replace("glass ", "glass-prominent ").replace(" text-primary", "") : TOOL}
          >
            SVG
          </button>
          <span className="flex-1" />
          <button onClick={removeSelected} disabled={!selected} aria-label="Ausgewählten Umriss löschen" className="glass text-danger flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
            <Trash2 className="h-[18px] w-[18px]" />
          </button>
          <button onClick={undo} disabled={history.length === 0 || busy} aria-label="Rückgängig" className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary">
            <Undo2 className="h-[18px] w-[18px]" strokeWidth={2.4} />
          </button>
        </div>
      </footer>
    </div>
  );
}
