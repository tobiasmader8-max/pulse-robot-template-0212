import { useState, type ReactNode } from "react";
import { Fold } from "./kit";
import { useWidth } from "./use-width";

const CH = 200;
const PAD = { l: 40, r: 8, t: 12, b: 24 };

export function niceTicks(min: number, max: number, count = 4, steps = [1, 2, 2.5, 5, 10]) {
  const rawStep = Math.max(max - min, 1e-6) / count;
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const step = steps.map((s) => s * mag).find((s) => s >= rawStep)!;
  const lo = Math.floor(min / step + 1e-9) * step;
  const n = Math.ceil((max - lo) / step - 1e-9);
  return Array.from({ length: n + 1 }, (_, i) => lo + i * step);
}

/** Achsen, Antippen und Tabellenansicht für alle Diagramme. */
export function Chart({ label, ticks, tickText, slots, xLabels, children, tip, table }: {
  label: string; ticks: number[]; tickText: (n: number) => string; slots: { x: number }[]; xLabels: { x: number; text: string }[];
  children: (y: (v: number) => number, x: (u: number) => number, active?: number) => ReactNode;
  tip: (i: number) => ReactNode; table: { head: string[]; rows: string[][] };
}) {
  const [active, setActive] = useState<number>();
  const [ref, CW] = useWidth<SVGSVGElement>();
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (CH - PAD.t - PAD.b);
  const x = (u: number) => PAD.l + u * (CW - PAD.l - PAD.r);
  const at = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * CW;
    let best = 0;
    slots.forEach((s, i) => { if (Math.abs(x(s.x) - px) < Math.abs(x(slots[best].x) - px)) best = i; });
    if (slots.length) setActive(best);
  };
  const shown = active !== undefined && active < slots.length ? active : undefined;
  return (
    <figure>
      <div aria-live="polite" className="min-h-10 text-sm tabular-nums">{shown === undefined ? <span className="text-muted-foreground">Tippe ins Diagramm für einzelne Werte</span> : tip(shown)}</div>
      <svg ref={ref} viewBox={`0 0 ${CW} ${CH}`} className="w-full touch-pan-y rounded-lg" role="group" aria-label={`${label}. Mit den Pfeiltasten durchgehen, alle Werte stehen in der Tabelle darunter.`} tabIndex={0}
        onPointerDown={at} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && at(e)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (d && slots.length) { e.preventDefault(); setActive(Math.min(slots.length - 1, Math.max(0, (shown ?? (d > 0 ? -1 : slots.length)) + d))); }
        }}>
        {ticks.map((t) => <g key={t}><line x1={PAD.l} x2={CW - PAD.r} y1={y(t)} y2={y(t)} className="stroke-border" /><text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" className="fill-muted-foreground text-[12px] tabular-nums">{tickText(t)}</text></g>)}
        {shown !== undefined && <line x1={x(slots[shown].x)} x2={x(slots[shown].x)} y1={PAD.t} y2={CH - PAD.b} className="stroke-muted-foreground" />}
        {children(y, x, shown)}
        {xLabels.map((l) => <text key={l.x} x={x(l.x)} y={CH - 6} textAnchor={l.x < 0.03 ? "start" : l.x > 0.97 ? "end" : "middle"} className="fill-muted-foreground text-[12px]">{l.text}</text>)}
      </svg>
      <Fold title="Als Tabelle" className="text-sm font-medium">
        <table className="w-full text-sm font-normal tabular-nums"><thead><tr>{table.head.map((h, i) => <th key={h} className={`py-2 font-medium ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody>{table.rows.map((r) => <tr key={r[0]} className="border-t">{r.map((c, i) => <td key={i} className={`py-2 ${i ? "text-right" : ""}`}>{c}</td>)}</tr>)}</tbody></table>
      </Fold>
    </figure>
  );
}
