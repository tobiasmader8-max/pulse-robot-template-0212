import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, ScanSearch, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { contains, detectHolds, growHold, loadBitmap, parseSvgShapes, type Bitmap } from "@/lib/detect";
import { errorMessage } from "@/lib/holds";
import type { HoldShape } from "@/lib/types";
import { useLockScroll } from "@/hooks/useLockScroll";
import { Slider } from "@/components/ui/slider";
import Spinner from "@/components/Spinner";
import WallCanvas from "@/components/WallCanvas";

const newId = () => crypto.randomUUID().slice(0, 13);
const toShapes = (polygons: number[][][]): HoldShape[] => polygons.map((pts) => ({ id: newId(), pts }));
const TOOL = "glass flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[15px] font-medium text-primary";

/** Review and correct the hold outlines of a wall: remove wrong ones, add missed ones, re-detect or import an SVG. */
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
  const [detectOpen, setDetectOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const bitmap = useRef<Bitmap | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (!wall.data || loaded.current) return;
    loaded.current = true;
    setShapes(wall.data.hold_shapes ?? []);
    // Walls from before the detection existed start empty: offer the detection right away.
    if (!wall.data.hold_shapes?.length) setDetectOpen(true);
    loadBitmap(wall.data.image_url)
      .then((b) => (bitmap.current = b))
      .catch(() => toast.error("Das Foto konnte nicht analysiert werden."));
  }, [wall.data]);

  const change = (next: HoldShape[]) => {
    setHistory((h) => [...h.slice(-29), shapes]);
    setShapes(next);
  };

  const active = useMemo(() => new Set(selected ? [selected] : []), [selected]);

  if (wall.isLoading) return <Spinner full />;
  if (wall.error || !wall.data) return <p className="text-danger p-6 text-[15px]">{errorMessage(wall.error ?? "Wand nicht gefunden.")}</p>;
  const w = wall.data;
  if (!w.can_manage) return <p className="text-danger p-6 text-[15px]">Die Griff-Umrisse dürfen nur Admins dieser Halle bearbeiten.</p>;

  const onTap = ({ x, y }: { x: number; y: number }) => {
    // Tapping an outline selects it (smallest one wins when they overlap); tapping the wall adds one.
    const hit = shapes.filter((s) => contains(s.pts, x, y)).sort((a, b) => a.pts.length - b.pts.length)[0];
    if (hit) return setSelected((cur) => (cur === hit.id ? null : hit.id));
    if (!bitmap.current) return;
    const shape = { id: newId(), pts: growHold(bitmap.current, x, y) };
    change([...shapes, shape]);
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

  const redetect = () => {
    if (!bitmap.current) return;
    change(toShapes(detectHolds(bitmap.current, sensitivity)));
    setSelected(null);
  };

  const importSvg = async (file: File | undefined) => {
    if (!file) return;
    try {
      change(toShapes(parseSvgShapes(await file.text())));
      setSelected(null);
      toast.success("Umrisse aus der SVG übernommen");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      await api.saveWallShapes(w.id, shapes);
      await queryClient.invalidateQueries({ queryKey: ["wall-shapes", w.id] });
      queryClient.invalidateQueries({ queryKey: ["wall", w.id] });
      navigate(`/wall/${w.id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  const close = () => {
    if (history.length > 0 && !window.confirm("Änderungen verwerfen?")) return;
    navigate(`/wall/${w.id}`, { replace: true });
  };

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
        <button onClick={save} disabled={busy} className="flex h-11 items-center justify-self-end px-3 text-[17px] font-semibold text-primary active:opacity-60 disabled:opacity-35">
          {busy ? "Sichert…" : "Sichern"}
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
      </div>

      <footer className="material pb-safe shrink-0 border-t border-border/50">
        {detectOpen ? (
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
            <button onClick={redetect} className="flex h-11 shrink-0 items-center px-2 text-[15px] font-semibold text-primary active:opacity-60">
              Neu erkennen
            </button>
          </div>
        ) : (
          <p className="flex h-[56px] items-center justify-center px-4 text-center text-[13px] text-muted-foreground">
            {selected
              ? "Umriss ausgewählt – löschen oder woanders tippen"
              : "Auf einen fehlenden Griff tippen, um ihn zu umranden. Umriss antippen zum Auswählen."}
          </p>
        )}
        <div className="flex items-center gap-2 overflow-x-auto px-3 pb-2.5">
          <button
            onClick={() => setDetectOpen((v) => !v)}
            aria-pressed={detectOpen}
            className={detectOpen ? TOOL.replace("glass", "glass-prominent").replace("text-primary", "") : TOOL}
          >
            <ScanSearch className="h-[18px] w-[18px]" />
            Erkennung
          </button>
          <label className={`${TOOL} cursor-pointer`}>
            <FileUp className="h-[18px] w-[18px]" />
            SVG
            <input type="file" accept=".svg,image/svg+xml" className="sr-only" onChange={(e) => importSvg(e.target.files?.[0])} />
          </label>
          <span className="flex-1" />
          <button onClick={removeSelected} disabled={!selected} aria-label="Ausgewählten Umriss löschen" className="glass text-danger flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
            <Trash2 className="h-[18px] w-[18px]" />
          </button>
          <button onClick={undo} disabled={history.length === 0} aria-label="Rückgängig" className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary">
            <Undo2 className="h-[18px] w-[18px]" strokeWidth={2.4} />
          </button>
        </div>
      </footer>
    </div>
  );
}
