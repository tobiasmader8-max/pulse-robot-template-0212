import { HOLD_TYPES } from "@/lib/holds";
import type { Hold } from "@/lib/types";

export default function Legend({ holds }: { holds: Hold[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {HOLD_TYPES.map(({ type, label, color }) => (
        <li key={type} className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full border-[3px]" style={{ borderColor: color }} />
          {label}
          <span className="tabular text-foreground">{holds.filter((h) => h.type === type).length}</span>
        </li>
      ))}
    </ul>
  );
}

export function GradeBadge({ grade, className = "" }: { grade: string; className?: string }) {
  return (
    <span
      className={`tabular inline-flex h-9 min-w-[2.75rem] shrink-0 items-center justify-center rounded-lg bg-primary/15 px-2 text-sm font-bold text-primary ${className}`}
    >
      {grade}
    </span>
  );
}
