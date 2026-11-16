import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, Heart } from "lucide-react";
import type { Boulder } from "@/lib/types";
import { GradeBadge } from "./Legend";

interface Props {
  boulder: Boulder;
  /** Second line; defaults to creator, hold count and ascents. */
  detail?: string;
  sent?: boolean;
  /** Replaces the chevron, e.g. with a delete button. The row is then not a link. */
  action?: ReactNode;
  /** Ordered ids of the list this row is part of, so the boulder page can swipe through it. */
  ids?: string[];
}

export const LIST_INSET = { "--separator-inset": "4.65rem" } as React.CSSProperties;

export default function BoulderRow({ boulder: b, detail, sent, action, ids }: Props) {
  const content = (
    <>
      <GradeBadge grade={b.grade ?? "Proj."} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px]">{b.name}</p>
        <p className="truncate text-[13px] text-muted-foreground">
          {detail ??
            `${b.creator_name} · ${b.holds.length} Griffe · ${b.ascent_count} ${b.ascent_count === 1 ? "Begehung" : "Begehungen"}`}
        </p>
      </div>
      {b.like_count > 0 && (
        <span className="tabular flex shrink-0 items-center gap-0.5 text-[13px] text-muted-foreground">
          <Heart className="h-3.5 w-3.5" fill={b.liked ? "#FF3B30" : "none"} stroke={b.liked ? "#FF3B30" : "currentColor"} />
          {b.like_count}
        </span>
      )}
      {sent && (
        <span
          className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[#34C759] text-white"
          title="Von dir geklettert"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={3.5} aria-label="Von dir geklettert" />
        </span>
      )}
    </>
  );
  return (
    <li>
      {action ? (
        <div className="flex min-h-[60px] items-center gap-3 py-2 pl-4 pr-2">
          {content}
          {action}
        </div>
      ) : (
        <Link to={`/boulder/${b.id}`} state={{ ids }} className="flex min-h-[60px] items-center gap-3 px-4 py-2 active:bg-secondary">
          {content}
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
        </Link>
      )}
    </li>
  );
}
