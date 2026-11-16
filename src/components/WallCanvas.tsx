import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { HOLD_META } from "@/lib/holds";
import type { Hold } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Point {
  x: number;
  y: number;
}

interface Props {
  imageUrl: string;
  width: number;
  height: number;
  holds: Hold[];
  /** Fill the parent's height (editor) instead of sizing to the image. */
  fill?: boolean;
  editable?: boolean;
  selectedId?: string | null;
  onTap?: (p: Point) => void;
  onSelect?: (id: string) => void;
  onMoveStart?: (id: string) => void;
  onMove?: (id: string, p: Point) => void;
  className?: string;
}

const ZOOMS = [1, 1.5, 2, 3, 4];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const HoldRing = memo(function HoldRing({
  hold,
  imgW,
  imgH,
  selected,
}: {
  hold: Hold;
  imgW: number;
  imgH: number;
  selected: boolean;
}) {
  const meta = HOLD_META[hold.type];
  const cx = hold.x * imgW;
  const cy = hold.y * imgH;
  const r = hold.r * imgW;
  const sw = imgW * 0.0045;
  const badge = Math.max(r * 0.42, imgW * 0.013);
  const offset = r * 0.7071;
  return (
    <g data-hold={hold.id} style={selected ? { touchAction: "none", cursor: "grab" } : undefined}>
      <circle cx={cx} cy={cy} r={r + sw} fill="transparent" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#000" strokeOpacity={0.55} strokeWidth={sw * 2} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={meta.color} strokeWidth={sw} />
      {selected && (
        <circle
          cx={cx}
          cy={cy}
          r={r + sw * 2.4}
          fill="none"
          stroke="#fff"
          strokeWidth={sw * 0.6}
          strokeDasharray={`${sw * 2} ${sw * 1.6}`}
        />
      )}
      {hold.n != null && (
        <>
          <circle cx={cx + offset} cy={cy - offset} r={badge} fill={meta.color} stroke="#000" strokeOpacity={0.5} strokeWidth={sw * 0.4} />
          <text
            x={cx + offset}
            y={cy - offset}
            fill={meta.text}
            fontSize={badge * (hold.n > 9 ? 1.1 : 1.35)}
            fontWeight={700}
            textAnchor="middle"
            dominantBaseline="central"
            style={{ pointerEvents: "none", userSelect: "none" }}
          >
            {hold.n}
          </text>
        </>
      )}
    </g>
  );
});

export default function WallCanvas({
  imageUrl,
  width,
  height,
  holds,
  fill,
  editable,
  selectedId,
  onTap,
  onSelect,
  onMoveStart,
  onMove,
  className,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const gesture = useRef<{ x: number; y: number; id: string | null; drag: boolean; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = fill ? el.clientHeight : Math.min((w * height) / width, window.innerHeight * 0.72);
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fill, width, height]);

  // Stop the page from scrolling while the selected ring is being dragged.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !editable) return;
    const onTouchStart = (e: TouchEvent) => {
      const id = (e.target as Element).closest("[data-hold]")?.getAttribute("data-hold");
      if (id && id === selectedId && e.touches.length === 1) e.preventDefault();
    };
    svg.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => svg.removeEventListener("touchstart", onTouchStart);
  }, [editable, selectedId]);

  const toPoint = (e: PointerEvent): Point => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: clamp01((e.clientX - rect.left) / rect.width), y: clamp01((e.clientY - rect.top) / rect.height) };
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!editable || !e.isPrimary || e.button !== 0) return;
    const id = (e.target as Element).closest("[data-hold]")?.getAttribute("data-hold") ?? null;
    const drag = id != null && id === selectedId;
    gesture.current = { x: e.clientX, y: e.clientY, id, drag, moved: false };
    if (drag) e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (!g?.drag || !g.id) return;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4) return;
      g.moved = true;
      onMoveStart?.(g.id);
    }
    onMove?.(g.id, toPoint(e));
  };

  const onPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.moved || Math.hypot(e.clientX - g.x, e.clientY - g.y) > 10) return;
    if (g.id) onSelect?.(g.id);
    else onTap?.(toPoint(e));
  };

  const fitW = Math.min(box.w, (box.h * width) / height);
  const innerW = fitW * zoom;
  const innerH = (innerW * height) / width;
  const zi = ZOOMS.indexOf(zoom);

  return (
    <div ref={wrapRef} className={cn("relative w-full overflow-hidden bg-black", fill && "h-full", className)}>
      <div className="flex overflow-auto overscroll-contain" style={{ height: box.h || undefined }}>
        {box.w > 0 && (
          <div className="relative m-auto shrink-0" style={{ width: innerW, height: innerH }}>
            <img
              src={imageUrl}
              alt="Foto der Boulderwand"
              draggable={false}
              decoding="async"
              className="block h-full w-full select-none"
            />
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              className={cn("absolute inset-0 h-full w-full", editable && "cursor-crosshair")}
              style={{ touchAction: "pan-x pan-y pinch-zoom", pointerEvents: editable ? "auto" : "none" }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => (gesture.current = null)}
            >
              {holds.map((h) => (
                <HoldRing key={h.id} hold={h} imgW={width} imgH={height} selected={editable === true && h.id === selectedId} />
              ))}
            </svg>
          </div>
        )}
      </div>

      <div className="material absolute bottom-2.5 right-2.5 flex items-center overflow-hidden rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.18)]">
        <button
          type="button"
          aria-label="Herauszoomen"
          disabled={zi <= 0}
          onClick={() => setZoom(ZOOMS[zi - 1])}
          className="flex h-9 w-10 items-center justify-center active:opacity-50 disabled:opacity-30"
        >
          <Minus className="h-4 w-4" strokeWidth={2.5} />
        </button>
        <span className="h-4 w-px bg-border" />
        <button
          type="button"
          aria-label="Hineinzoomen"
          disabled={zi >= ZOOMS.length - 1}
          onClick={() => setZoom(ZOOMS[zi + 1])}
          className="flex h-9 w-10 items-center justify-center active:opacity-50 disabled:opacity-30"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
