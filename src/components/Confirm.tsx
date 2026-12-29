import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export type Question = { title: string; text: string; action: string; danger?: boolean; run: () => unknown };

export function ConfirmDialog({ question, onClose }: { question?: Question; onClose: () => void }) {
  return (
    <AlertDialog open={!!question} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent className="glass [--glass-fill:0.86] max-w-[calc(100vw-2rem)] rounded-2xl sm:max-w-md">
        <AlertDialogHeader><AlertDialogTitle>{question?.title}</AlertDialogTitle><AlertDialogDescription>{question?.text}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel className="h-12">Abbrechen</AlertDialogCancel>
          <AlertDialogAction className={cn("h-12", question?.danger && "bg-destructive text-destructive-foreground")}
            onClick={() => void (async () => question?.run())().catch(() => toast.error("Das hat nicht geklappt, deine Daten sind unverändert"))}>{question?.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Für Löschen mit einem einzigen Tipp: Der Knopf fragt vorher nach. */
export function Confirm({ children, ...q }: Question & { children: (ask: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>{children(() => setOpen(true))}<ConfirmDialog question={open ? { danger: true, ...q } : undefined} onClose={() => setOpen(false)} /></>;
}
