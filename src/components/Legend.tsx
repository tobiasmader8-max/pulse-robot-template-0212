import { HOLD_TYPES, holdHas } from "@/lib/holds";
import type { AscentStyle, Hold } from "@/lib/types";
import { STYLE_LABEL } from "@/lib/holds";
import { useRingShapes } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export default function Legend({ holds }: { holds: Hold[] }) {
  const shapes = useRingShapes();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-[13px] text-muted-foreground">
      {HOLD_TYPES.map(({ type, label, color }) => (
        <li key={type} className="flex items-center gap-1.5">
          <span
            className="flex h-3.5 w-3.5 items-center justify-center rounded-full border-[2.5px] text-[8px] font-extrabold leading-none"
            style={{
              borderColor: color,
              borderStyle: shapes && type === "foot" ? "dashed" : "solid",
              outline: shapes && type === "start" ? `2px solid ${color}` : undefined,
              outlineOffset: 1.5,
              color: "hsl(var(--foreground))",
            }}
          >
            {shapes && type === "top" ? "T" : ""}
          </span>
          {label}
          <span className="tabular font-medium text-foreground">{holds.filter((h) => holdHas(h, type)).length}</span>
        </li>
      ))}
    </ul>
  );
}

export function GradeBadge({ grade, className }: { grade: string; className?: string }) {
  return (
    <span
      className={cn(
        "rounded-font tabular inline-flex h-9 min-w-[2.9rem] shrink-0 items-center justify-center rounded-[10px] bg-primary/[0.14] px-2 text-[15px] font-bold text-primary",
        className,
      )}
    >
      {grade}
    </span>
  );
}

export function StyleTag({ style }: { style: AscentStyle }) {
  return <span className={cn("tag", `tag-${style}`)}>{STYLE_LABEL[style]}</span>;
}

export function ErrorNote({ children }: { children: string }) {
  return (
    <p role="alert" className="text-danger rounded-xl bg-card px-4 py-3 text-[15px]">
      {children}
    </p>
  );
}
