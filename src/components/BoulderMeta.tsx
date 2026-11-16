import { Hand, Star } from "lucide-react";
import { KIND_LABEL } from "@/lib/holds";
import type { BoulderKind } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Five stars filled to the rounded average; all hollow while nobody has rated. */
export function Stars({ value, className, size = 14 }: { value: number | null; className?: string; size?: number }) {
  const filled = value ? Math.round(value) : 0;
  return (
    <span
      className={cn("inline-flex items-center gap-px", className)}
      role="img"
      aria-label={value ? `Bewertung ${value.toLocaleString("de-DE")} von 5 Sternen` : "Noch keine Bewertung"}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          width={size}
          height={size}
          strokeWidth={1.8}
          className={n <= filled ? "fill-[#FFCC00] text-[#FFCC00]" : "text-muted-foreground/50"}
        />
      ))}
    </span>
  );
}

/** Shown on boulders where a hold may not be taken with both hands. */
export function NoMatchIcon({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex h-[18px] w-[18px] shrink-0", className)} role="img" aria-label="Matchen nicht erlaubt" title="Matchen nicht erlaubt">
      <Hand className="h-[18px] w-[18px]" strokeWidth={2} />
      <svg viewBox="0 0 18 18" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path d="M2.5 15.5 15.5 2.5" stroke="hsl(var(--background))" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M2.5 15.5 15.5 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function KindTag({ kind, className }: { kind: BoulderKind | null; className?: string }) {
  if (!kind) return null;
  return <span className={cn("tag bg-secondary text-foreground/80", className)}>{KIND_LABEL[kind]}</span>;
}

/** The grade, or "Projekt" for a boulder nobody has graded yet. */
export function GradeText({ grade, className }: { grade: string | null; className?: string }) {
  return (
    <span className={cn("rounded-font tabular font-bold leading-none", !grade && "text-[0.72em] tracking-normal", className)}>
      {grade ?? "Projekt"}
    </span>
  );
}
