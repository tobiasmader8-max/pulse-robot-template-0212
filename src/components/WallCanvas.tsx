import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { HOLD_META } from "@/lib/holds";
import { useRingShapes } from "@/lib/prefs";
import type { Hold } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Point {
  x: number;
  y: number;
}

interface Props {
  imageUrl: string;
  /** Small preview shown until the full photo has loaded. */
  placeholderUrl?: string;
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

const MAX_ZOOM = 6;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

type RingMotion = "draw" | "pop" | undefined;

const HoldRing = memo(function HoldRing({
  hold,
  imgW,
  imgH,
  selected,
  motion,
  delay,
  shapes,
}: {
  /** Mark hold types by shape as well as colour. */
  shapes: boolean;
  hold: Hold;
  imgW: number;
  imgH: number;
  selected: boolean;
  motion: RingMotion;
  /** Milliseconds before this ring starts drawing, so the line reads from start to top. */
  delay: number;
}) {
  const meta = HOLD_META[hold.type];
  const cx = hold.x * imgW;
  const cy = hold.y * imgH;
  const r = hold.r * imgW;
  const sw = imgW * 0.0045;
  const badge = Math.max(r * 0.42, imgW * 0.013);
  const offset = r * 0.7071;
  // A dashed ring cannot use the dash-based draw animation, so it fades in instead.
  const dashed = shapes && hold.type === "foot";
  const draw = motion !== "draw" ? {} : dashed ? { className: "ring-badge" } : { pathLength: 1, className: "ring-draw" };
  const dash = dashed ? { strokeDasharray: `${sw * 2.4} ${sw * 2}` } : {};
  const outer = r + sw * 2.6;
  return (
    <g
      data-hold={hold.id}
      className={motion === "pop" ? "ring-pop" : undefined}
      style={{
        ...(selected ? { touchAction: "none", cursor: "grab" } : undefined),
        ...(motion === "draw" ? ({ "--ring-delay": `${delay}ms` } as React.CSSProperties) : undefined),
      }}
    >
      <circle cx={cx} cy={cy} r={r + sw} fill="transparent" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#000" strokeOpacity={0.55} strokeWidth={sw * 2} {...draw} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={meta.color} strokeWidth={sw} {...dash} {...draw} />
      {shapes && hold.type === "start" && (
        <>
          <circle cx={cx} cy={cy} r={outer} fill="none" stroke="#000" strokeOpacity={0.55} strokeWidth={sw * 2} {...draw} />
          <circle cx={cx} cy={cy} r={outer} fill="none" stroke={meta.color} strokeWidth={sw} {...draw} />
        </>
      )}
      {shapes && hold.type === "top" && (
        <g className={motion === "draw" ? "ring-badge" : undefined}>
          <circle cx={cx - offset} cy={cy - offset} r={badge} fill={meta.color} stroke="#000" strokeOpacity={0.5} strokeWidth={sw * 0.4} />
          <text
            x={cx - offset}
            y={cy - offset}
            fill={meta.text}
            fontSize={badge * 1.3}
            fontWeight={800}
            textAnchor="middle"
            dominantBaseline="central"
            style={{ pointerEvents: "none", userSelect: "none" }}
          >
            T
          </text>
        </g>
      )}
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
        <g className={motion === "draw" ? "ring-badge" : undefined}>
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
        </g>
      )}
    </g>
  );
});

const TYPE_RANK = { start: 0, foot: 1, hold: 1, top: 2 } as const;

/** Start holds first, then upwards, the top last — the order a climber reads the line. */
function drawDelays(holds: Hold[]) {
  const order = [...holds].sort((a, b) => TYPE_RANK[a.type] - TYPE_RANK[b.type] || b.y - a.y);
  const step = Math.min(55, 380 / Math.max(1, order.length));
  return new Map(order.map((h, i) => [h.id, Math.round(i * step)]));
}

export default function WallCanvas({
  imageUrl,
  placeholderUrl,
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
  const shapes = useRingShapes();
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  /** Image point (0..1) that must stay under a given screen point after the next zoom change. */
  const anchor = useRef<{ fx: number; fy: number; cx: number; cy: number } | null>(null);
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

  const zoomAt = useCallback((next: number, clientX: number, clientY: number) => {
    const inner = innerRef.current;
    if (!inner) return;
    const rect = inner.getBoundingClientRect();
    anchor.current = {
      fx: (clientX - rect.left) / rect.width,
      fy: (clientY - rect.top) / rect.height,
      cx: clientX,
      cy: clientY,
    };
    setZoom(Math.min(MAX_ZOOM, Math.max(1, next)));
  }, []);

  // After a zoom change, scroll so the anchored image point stays under the fingers.
  useLayoutEffect(() => {
    const a = anchor.current;
    const scroller = scrollerRef.current;
    const inner = innerRef.current;
    anchor.current = null;
    if (!a || !scroller || !inner) return;
    const rect = scroller.getBoundingClientRect();
    scroller.scrollLeft = a.fx * inner.offsetWidth - (a.cx - rect.left);
    scroller.scrollTop = a.fy * inner.offsetHeight - (a.cy - rect.top);
  }, [zoom]);

  // Pinch with two fingers (or ctrl/cmd + wheel) zooms the photo instead of the page.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let pinch: { dist: number; zoom: number } | null = null;
    const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        gesture.current = null;
        pinch = { dist: spread(e.touches), zoom: zoomRef.current };
        return;
      }
      // Keep the page still while the selected ring is being dragged.
      const id = (e.target as Element).closest("[data-hold]")?.getAttribute("data-hold");
      if (editable && id && id === selectedId) e.preventDefault();
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      zoomAt((pinch.zoom * spread(e.touches)) / pinch.dist, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAt(zoomRef.current * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    };

    scroller.addEventListener("touchstart", onTouchStart, { passive: false });
    scroller.addEventListener("touchmove", onTouchMove, { passive: false });
    scroller.addEventListener("touchend", onTouchEnd);
    scroller.addEventListener("touchcancel", onTouchEnd);
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      scroller.removeEventListener("touchstart", onTouchStart);
      scroller.removeEventListener("touchmove", onTouchMove);
      scroller.removeEventListener("touchend", onTouchEnd);
      scroller.removeEventListener("touchcancel", onTouchEnd);
      scroller.removeEventListener("wheel", onWheel);
    };
  }, [editable, selectedId, zoomAt]);

  const stepZoom = (factor: number) => {
    const rect = scrollerRef.current?.getBoundingClientRect();
    if (rect) zoomAt(zoom * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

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

  // Computed once per mount: later edits must not restart the entrance.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const delays = useMemo(() => (editable ? null : drawDelays(holds)), []);

  const fitW = Math.min(box.w, (box.h * width) / height);
  const innerW = fitW * zoom;
  const innerH = (innerW * height) / width;

  return (
    <div
      ref={wrapRef}
      data-zoomed={zoom > 1.01}
      className={cn("relative w-full overflow-hidden bg-black", fill && "h-full", className)}
    >
      <div ref={scrollerRef} className="flex overflow-auto overscroll-contain" style={{ height: box.h || undefined }}>
        {box.w > 0 && (
          <div
            ref={innerRef}
            className="relative m-auto shrink-0 bg-cover"
            style={{ width: innerW, height: innerH, backgroundImage: placeholderUrl ? `url("${placeholderUrl}")` : undefined }}
          >
            <img
              src={imageUrl}
              alt="Foto der Boulderwand"
              draggable={false}
              decoding="async"
              {...{ fetchpriority: "high" }}
              className="block h-full w-full select-none"
            />
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              className={cn("absolute inset-0 h-full w-full", editable && "cursor-crosshair")}
              style={{ pointerEvents: editable ? "auto" : "none" }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => (gesture.current = null)}
            >
              {holds.map((h) => (
                <HoldRing
                  key={h.id}
                  hold={h}
                  imgW={width}
                  imgH={height}
                  selected={editable === true && h.id === selectedId}
                  shapes={shapes}
                  motion={editable ? "pop" : "draw"}
                  delay={delays?.get(h.id) ?? 0}
                />
              ))}
            </svg>
          </div>
        )}
      </div>

      <div className="glass absolute bottom-3 right-3 flex items-center overflow-hidden rounded-full active:!scale-100">
        <button
          type="button"
          aria-label="Herauszoomen"
          disabled={zoom <= 1}
          onClick={() => stepZoom(1 / 1.6)}
          className="flex h-11 w-11 items-center justify-center active:opacity-50 disabled:opacity-30"
        >
          <Minus className="h-4 w-4" strokeWidth={2.5} />
        </button>
        <span className="h-4 w-px bg-border" />
        <button
          type="button"
          aria-label="Hineinzoomen"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => stepZoom(1.6)}
          className="flex h-11 w-11 items-center justify-center active:opacity-50 disabled:opacity-30"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
