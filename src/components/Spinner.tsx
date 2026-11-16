import { cn } from "@/lib/utils";

/** iOS activity indicator. */
export default function Spinner({ full, className }: { full?: boolean; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Lädt"
      className={cn("flex items-center justify-center py-16", full && "min-h-[100dvh] py-0", className)}
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6 animate-[spin_0.9s_steps(8)_infinite] text-muted-foreground">
        {Array.from({ length: 8 }, (_, i) => (
          <rect
            key={i}
            x="11"
            y="2"
            width="2"
            height="6"
            rx="1"
            fill="currentColor"
            opacity={0.25 + (i / 7) * 0.75}
            transform={`rotate(${i * 45} 12 12)`}
          />
        ))}
      </svg>
    </div>
  );
}
