import { HOLD_TYPES } from "@/lib/holds";
import type { AscentStyle, Hold } from "@/lib/types";
import { STYLE_LABEL } from "@/lib/holds";
import { cn } from "@/lib/utils";

export default function Legend({ holds }: { holds: Hold[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-[13px] text-muted-foreground">
      {HOLD_TYPES.map(({ type, label, color }) => (
        <li key={type} className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full border-[3px]" style={{ borderColor: color }} />
          {label}
          <span className="tabular font-medium text-foreground">{holds.filter((h) => h.type === type).length}</span>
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
