import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { HOLD_META } from "@/lib/holds";
import { useRingShapes } from "@/lib/prefs";
import type { Hold, HoldShape, HoldType } from "@/lib/types";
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
  /** Every hold outline of the wall, shown faintly so they can be picked (editors). */
  outlines?: HoldShape[];
  /** Outlines to emphasise among `outlines`, e.g. the one about to be removed. */
  activeOutlines?: ReadonlySet<string>;
  /** Darken the photo outside the boulder's holds so the line stands out. */
  dim?: boolean;
  /** Show the holds' numbers (default true). */
  numbers?: boolean;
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
  ns,
  numbers,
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
  /** Prefix for the ids of this canvas's masks and clip paths. */
  ns: string;
  numbers: boolean;
}) {
  const meta = HOLD_META[hold.type];
  // A hold marked twice shows its first colour on the left half and the second on the right.
  const meta2 = hold.type2 && hold.type2 !== hold.type ? HOLD_META[hold.type2] : null;
  const has = (type: HoldType) => hold.type === type || hold.type2 === type;
  const key = hold.id.replace(/[^A-Za-z0-9-]/g, "");
  const halfId = `${ns}-h-${key}`;
  const cx = hold.x * imgW;
  const cy = hold.y * imgH;
  const r = hold.r * imgW;
  const sw = imgW * 0.0045;
  /** Width of the coloured edge, which sits entirely outside the hold. */
  const edge = sw * 1.6;
  const badge = Math.max(r * 0.42, imgW * 0.013);
  const offset = r * 0.7071 + edge * 0.5;
  // A dashed ring cannot use the dash-based draw animation, so it fades in instead.
  const dashedFor = (type: HoldType | undefined) => shapes && type === "foot";
  const drawFor = (dashed: boolean) =>
    motion !== "draw" ? {} : dashed ? { className: "ring-badge" } : { pathLength: 1, className: "ring-draw" };
  const dashFor = (dashed: boolean) => (dashed ? { strokeDasharray: `${sw * 2.4} ${sw * 2}` } : {});
  const first = { ...dashFor(dashedFor(hold.type)), ...drawFor(dashedFor(hold.type)) };
  const second = { ...dashFor(dashedFor(hold.type2)), ...drawFor(dashedFor(hold.type2)) };
  const anyDraw = drawFor(false);
  const half = meta2 && (
    <clipPath id={halfId}>
      <rect x={cx} y={0} width={imgW} height={imgH} />
    </clipPath>
  );

  if (hold.pts) {
    const pts = hold.pts.map(([x, y]) => [x * imgW, y * imgH]);
    const points = pts.map((p) => p.join(",")).join(" ");
    const outId = `${ns}-o-${key}`;
    /** The same outline, grown around the hold's centre and pushed out by `by` units. */
    const grown = (scale: number, by: number) =>
      pts.map(([x, y]) => `${cx + (x - cx) * scale + Math.sign(x - cx) * by},${cy + (y - cy) * scale + Math.sign(y - cy) * by}`).join(" ");
    const right = Math.max(...pts.map((p) => p[0])) + edge * 0.5;
    const left = Math.min(...pts.map((p) => p[0])) - edge * 0.5;
    const top = Math.min(...pts.map((p) => p[1])) - edge * 0.5;
    const mark = Math.max(imgW * 0.013, Math.min(r * 0.5, imgW * 0.02));
    // Strokes are drawn twice as wide and the inside is masked away, so the edge grows outwards only.
    const stroke = { points, fill: "none", strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
    return (
      <g
        data-hold={hold.id}
        className={motion === "pop" ? "ring-pop" : undefined}
        style={motion === "draw" ? ({ "--ring-delay": `${delay}ms` } as React.CSSProperties) : undefined}
      >
        <defs>
          <mask id={outId} maskUnits="userSpaceOnUse" x={-imgW} y={-imgH} width={imgW * 3} height={imgH * 3}>
            <rect x={-imgW} y={-imgH} width={imgW * 3} height={imgH * 3} fill="#fff" />
            <polygon points={points} fill="#000" />
          </mask>
          {half}
        </defs>
        <polygon points={points} fill={meta.color} fillOpacity={selected ? 0.3 : 0.1} />
        <g mask={`url(#${outId})`}>
          <polygon {...stroke} stroke="#000" strokeOpacity={0.6} strokeWidth={(edge + sw * 0.7) * 2} {...anyDraw} />
          <polygon {...stroke} stroke={meta.color} strokeWidth={edge * 2} {...first} />
          {meta2 && <polygon {...stroke} stroke={meta2.color} strokeWidth={edge * 2} clipPath={`url(#${halfId})`} {...second} />}
        </g>
        {shapes && has("start") && (
          <polygon points={grown(1.12, edge + sw * 2.2)} fill="none" stroke={HOLD_META.start.color} strokeWidth={sw} strokeLinejoin="round" {...anyDraw} />
        )}
        {selected && (
          <polygon points={grown(1.18, edge + sw * 3.2)} fill="none" stroke="#fff" strokeWidth={sw * 0.6} strokeDasharray={`${sw * 2} ${sw * 1.6}`} strokeLinejoin="round" />
        )}
        {shapes && has("top") && (
          <g className={motion === "draw" ? "ring-badge" : undefined}>
            <circle cx={left} cy={top} r={mark} fill={HOLD_META.top.color} stroke="#000" strokeOpacity={0.5} strokeWidth={sw * 0.4} />
            <text x={left} y={top} fill={HOLD_META.top.text} fontSize={mark * 1.3} fontWeight={800} textAnchor="middle" dominantBaseline="central" style={{ pointerEvents: "none", userSelect: "none" }}>
              T
            </text>
          </g>
        )}
        {numbers && hold.n != null && (
          <g className={motion === "draw" ? "ring-badge" : undefined}>
            <circle cx={right} cy={top} r={mark} fill={meta.color} stroke="#000" strokeOpacity={0.5} strokeWidth={sw * 0.4} />
            <text x={right} y={top} fill={meta.text} fontSize={mark * (hold.n > 9 ? 1.1 : 1.35)} fontWeight={700} textAnchor="middle" dominantBaseline="central" style={{ pointerEvents: "none", userSelect: "none" }}>
              {hold.n}
            </text>
          </g>
        )}
      </g>
    );
  }

  // Rings: the coloured band starts at the radius and grows outwards.
  const band = r + edge / 2;
  const outer = r + edge + sw * 2.6;
  return (
    <g
      data-hold={hold.id}
      className={motion === "pop" ? "ring-pop" : undefined}
      style={{
        ...(selected ? { touchAction: "none", cursor: "grab" } : undefined),
        ...(motion === "draw" ? ({ "--ring-delay": `${delay}ms` } as React.CSSProperties) : undefined),
      }}
    >
      {half && <defs>{half}</defs>}
      <circle cx={cx} cy={cy} r={r + edge + sw} fill="transparent" />
      <circle cx={cx} cy={cy} r={r + (edge + sw * 0.7) / 2} fill="none" stroke="#000" strokeOpacity={0.55} strokeWidth={edge + sw * 0.7} {...anyDraw} />
      <circle cx={cx} cy={cy} r={band} fill="none" stroke={meta.color} strokeWidth={edge} {...first} />
      {meta2 && <circle cx={cx} cy={cy} r={band} fill="none" stroke={meta2.color} strokeWidth={edge} clipPath={`url(#${halfId})`} {...second} />}
      {shapes && has("start") && (
        <>
          <circle cx={cx} cy={cy} r={outer} fill="none" stroke="#000" strokeOpacity={0.55} strokeWidth={sw * 2} {...anyDraw} />
          <circle cx={cx} cy={cy} r={outer} fill="none" stroke={HOLD_META.start.color} strokeWidth={sw} {...anyDraw} />
        </>
      )}
      {shapes && has("top") && (
        <g className={motion === "draw" ? "ring-badge" : undefined}>
          <circle cx={cx - offset} cy={cy - offset} r={badge} fill={HOLD_META.top.color} stroke="#000" strokeOpacity={0.5} strokeWidth={sw * 0.4} />
          <text
            x={cx - offset}
            y={cy - offset}
            fill={HOLD_META.top.text}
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
          r={r + edge + sw * 2.4}
          fill="none"
          stroke="#fff"
          strokeWidth={sw * 0.6}
          strokeDasharray={`${sw * 2} ${sw * 1.6}`}
        />
      )}
      {numbers && hold.n != null && (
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
  outlines,
  activeOutlines,
  dim,
  numbers = true,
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
  const maskId = `dim${useId().replace(/[^a-z0-9]/gi, "")}`;
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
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

  /**
   * Zooming in two phases, so gestures stay smooth even with many outlines:
   * while the fingers move, the photo is only scaled and moved with a GPU transform;
   * when they let go, the real size is laid out once and the scroll position set to match.
   */
  interface Live {
    /** Layout position of the photo and the scroll offset at gesture start. */
    left: number;
    top: number;
    scrollX: number;
    scrollY: number;
    /** Photo point under the gesture centre at start, in pixels of the then-current layout. */
    px: number;
    py: number;
    width: number;
    height: number;
    zoom: number;
    /** Scale relative to `zoom`, and where the gesture centre is now. */
    scale: number;
    mx: number;
    my: number;
    /** Transform currently applied. */
    tx: number;
    ty: number;
    ts: number;
  }
  const live = useRef<Live | null>(null);
  const animation = useRef(0);
  const pending = useRef<{ x: number; y: number } | null>(null);

  const apply = (g: Live) => {
    const inner = innerRef.current;
    if (inner) inner.style.transform = `translate3d(${g.tx}px, ${g.ty}px, 0) scale(${g.ts})`;
  };

  /** Where the gesture puts the photo: the start point stays under the gesture centre. */
  const follow = (g: Live) => {
    const scroller = scrollerRef.current!;
    const left = g.left - (scroller.scrollLeft - g.scrollX);
    const top = g.top - (scroller.scrollTop - g.scrollY);
    g.tx = g.mx - left - g.px * g.scale;
    g.ty = g.my - top - g.py * g.scale;
    g.ts = g.scale;
  };

  const settle = (zoomValue: number, scroll: { x: number; y: number }) => {
    live.current = null;
    if (Math.abs(zoomValue - zoomRef.current) > 1e-4) {
      pending.current = scroll;
      setZoom(zoomValue);
      return;
    }
    const inner = innerRef.current;
    const scroller = scrollerRef.current;
    if (inner) {
      inner.style.transform = "";
      inner.style.willChange = "";
    }
    if (scroller) {
      scroller.scrollLeft = scroll.x;
      scroller.scrollTop = scroll.y;
    }
  };

  const begin = (x: number, y: number) => {
    const inner = innerRef.current;
    const scroller = scrollerRef.current;
    if (!inner || !scroller) return null;
    if (live.current) finish(false);
    inner.style.transform = "";
    const rect = inner.getBoundingClientRect();
    inner.style.transformOrigin = "0 0";
    inner.style.willChange = "transform";
    const g: Live = {
      left: rect.left,
      top: rect.top,
      scrollX: scroller.scrollLeft,
      scrollY: scroller.scrollTop,
      px: x - rect.left,
      py: y - rect.top,
      width: rect.width,
      height: rect.height,
      zoom: zoomRef.current,
      scale: 1,
      mx: x,
      my: y,
      tx: 0,
      ty: 0,
      ts: 1,
    };
    live.current = g;
    return g;
  };

  /** Ends a gesture: glides to the nearest valid position, then lays out the new size. */
  function finish(animate = true) {
    const g = live.current;
    const scroller = scrollerRef.current;
    if (!g || !scroller) return;
    cancelAnimationFrame(animation.current);
    const zoomValue = Math.min(MAX_ZOOM, Math.max(1, g.zoom * g.scale));
    const scale = zoomValue / g.zoom;
    const w = g.width * scale;
    const h = g.height * scale;
    const box = scroller.getBoundingClientRect();
    // Centred while smaller than the view, otherwise scrollable within bounds.
    const offX = Math.max(0, (box.width - w) / 2);
    const offY = Math.max(0, (box.height - h) / 2);
    const left = g.left - (scroller.scrollLeft - g.scrollX);
    const top = g.top - (scroller.scrollTop - g.scrollY);
    const wantLeft = g.mx - g.px * scale;
    const wantTop = g.my - g.py * scale;
    const x = Math.min(Math.max(0, w - box.width), Math.max(0, box.left + offX - wantLeft));
    const y = Math.min(Math.max(0, h - box.height), Math.max(0, box.top + offY - wantTop));
    const target = { tx: box.left + offX - x - left, ty: box.top + offY - y - top, ts: scale };
    const from = { tx: g.tx, ty: g.ty, ts: g.ts };
    const distance = Math.abs(target.tx - from.tx) + Math.abs(target.ty - from.ty) + Math.abs(target.ts - from.ts) * 100;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || distance < 1 || reduce) return settle(zoomValue, { x, y });
    const start = performance.now();
    const duration = 240;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - t, 3);
      g.tx = from.tx + (target.tx - from.tx) * e;
      g.ty = from.ty + (target.ty - from.ty) * e;
      g.ts = from.ts + (target.ts - from.ts) * e;
      apply(g);
      if (t < 1) animation.current = requestAnimationFrame(step);
      else settle(zoomValue, { x, y });
    };
    animation.current = requestAnimationFrame(step);
  }

  /** Animated zoom to a level, keeping the point under (x, y) in place. */
  const zoomTo = (level: number, x: number, y: number) => {
    const g = begin(x, y);
    if (!g) return;
    g.scale = level / g.zoom;
    finish();
  };

  // After the new size is laid out, drop the transform and scroll to the matching place.
  useLayoutEffect(() => {
    const target = pending.current;
    pending.current = null;
    const inner = innerRef.current;
    const scroller = scrollerRef.current;
    if (!inner || !scroller) return;
    inner.style.transform = "";
    inner.style.willChange = "";
    if (target) {
      scroller.scrollLeft = target.x;
      scroller.scrollTop = target.y;
    }
  }, [zoom]);

  // Pinch with two fingers (or ctrl/cmd + wheel) zooms the photo; a double tap zooms in or out.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let pinch: { dist: number } | null = null;
    let wheelTimer = 0;
    let lastTap = { t: 0, x: 0, y: 0 };
    let touchStart = { t: 0, x: 0, y: 0, moved: false };
    const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const centre = (t: TouchList) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2] as const;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        gesture.current = null;
        const [x, y] = centre(e.touches);
        if (begin(x, y)) pinch = { dist: spread(e.touches) };
        return;
      }
      if (e.touches.length === 1) {
        touchStart = { t: performance.now(), x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false };
      }
      // Keep the page still while the selected ring is being dragged.
      const id = (e.target as Element).closest("[data-hold]")?.getAttribute("data-hold");
      if (editable && id && id === selectedId && !(e.target as Element).closest("[data-hold]")?.querySelector("polygon")) {
        e.preventDefault();
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && Math.hypot(e.touches[0].clientX - touchStart.x, e.touches[0].clientY - touchStart.y) > 10) {
        touchStart.moved = true;
      }
      const g = live.current;
      if (!pinch || !g || e.touches.length !== 2) return;
      e.preventDefault();
      const [x, y] = centre(e.touches);
      // A little give past the limits, like in Photos.
      const raw = spread(e.touches) / pinch.dist;
      const min = 1 / g.zoom;
      const max = MAX_ZOOM / g.zoom;
      g.scale = raw < min ? min * Math.pow(raw / min, 0.3) : raw > max ? max * Math.pow(raw / max, 0.3) : raw;
      g.mx = x;
      g.my = y;
      follow(g);
      apply(g);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) {
        pinch = null;
        // The remaining finger must not start a tap or a swipe.
        touchStart.moved = true;
        finish();
        return;
      }
      if (editable || e.touches.length || touchStart.moved || performance.now() - touchStart.t > 250) return;
      const now = performance.now();
      const { x, y } = touchStart;
      if (now - lastTap.t < 300 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) {
        e.preventDefault();
        lastTap = { t: 0, x: 0, y: 0 };
        zoomTo(zoomRef.current > 1.5 ? 1 : 2.5, x, y);
      } else {
        lastTap = { t: now, x, y };
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const g = live.current ?? begin(e.clientX, e.clientY);
      if (!g) return;
      g.scale = Math.min(MAX_ZOOM / g.zoom, Math.max(1 / g.zoom, g.scale * Math.exp(-e.deltaY * 0.01)));
      g.mx = e.clientX;
      g.my = e.clientY;
      follow(g);
      apply(g);
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => finish(), 140);
    };

    scroller.addEventListener("touchstart", onTouchStart, { passive: false });
    scroller.addEventListener("touchmove", onTouchMove, { passive: false });
    scroller.addEventListener("touchend", onTouchEnd, { passive: false });
    scroller.addEventListener("touchcancel", onTouchEnd);
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearTimeout(wheelTimer);
      scroller.removeEventListener("touchstart", onTouchStart);
      scroller.removeEventListener("touchmove", onTouchMove);
      scroller.removeEventListener("touchend", onTouchEnd);
      scroller.removeEventListener("touchcancel", onTouchEnd);
      scroller.removeEventListener("wheel", onWheel);
    };
    // begin/finish/zoomTo only read refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, selectedId]);

  useEffect(() => () => cancelAnimationFrame(animation.current), []);

  const stepZoom = (factor: number) => {
    const rect = scrollerRef.current?.getBoundingClientRect();
    if (rect) zoomTo(Math.min(MAX_ZOOM, Math.max(1, zoom * factor)), rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const toPoint = (e: PointerEvent): Point => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: clamp01((e.clientX - rect.left) / rect.width), y: clamp01((e.clientY - rect.top) / rect.height) };
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!editable || !e.isPrimary || e.button !== 0) return;
    const id = (e.target as Element).closest("[data-hold]")?.getAttribute("data-hold") ?? null;
    // Outlined holds are fixed to the photo; only rings can be dragged.
    const drag = id != null && id === selectedId && !holds.find((h) => h.id === id)?.pts;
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
      className={cn("relative w-full overflow-hidden bg-[#101215]", fill && "h-full", className)}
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
              {dim && holds.length > 0 && (
                <>
                  <defs>
                    <mask id={maskId}>
                      <rect width={width} height={height} fill="#fff" />
                      {holds.map((h) =>
                        h.pts ? (
                          <polygon key={h.id} points={h.pts.map(([x, y]) => `${x * width},${y * height}`).join(" ")} fill="#000" />
                        ) : (
                          <circle key={h.id} cx={h.x * width} cy={h.y * height} r={h.r * width} fill="#000" />
                        ),
                      )}
                    </mask>
                  </defs>
                  <rect className="dim-fade" width={width} height={height} fill="#06080b" fillOpacity={0.55} mask={`url(#${maskId})`} style={{ pointerEvents: "none" }} />
                </>
              )}
              {outlines?.map((o) => {
                const active = activeOutlines?.has(o.id);
                const points = o.pts.map(([x, y]) => `${x * width},${y * height}`).join(" ");
                // Fixed on-screen line width, so outlines stay visible at any zoom and photo size.
                return (
                  <g key={o.id} style={{ pointerEvents: "none" }}>
                    <polygon
                      points={points}
                      fill={active ? "#00e5ff" : "#ffffff"}
                      fillOpacity={active ? 0.35 : 0.12}
                      stroke="#000"
                      strokeOpacity={0.55}
                      strokeWidth={active ? 4.5 : 3}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                    <polygon
                      points={points}
                      fill="none"
                      stroke={active ? "#00e5ff" : "#ffffff"}
                      strokeWidth={active ? 2.5 : 1.4}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })}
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
                  ns={maskId}
                  numbers={numbers}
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
