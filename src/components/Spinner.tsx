import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Spinner({ full, className }: { full?: boolean; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Lädt"
      className={cn("flex items-center justify-center py-16", full && "min-h-[100dvh] py-0", className)}
    >
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}
