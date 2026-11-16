import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/holds";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import ConfirmDelete from "./ConfirmDelete";

interface Field {
  key: string;
  label: string;
  placeholder: string;
  required?: boolean;
  type?: "text" | "password";
  minLength?: number;
  autoComplete?: string;
}

interface Props {
  title: string;
  description: string;
  fields: Field[];
  values: Record<string, string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (values: Record<string, string>) => Promise<unknown>;
  saveLabel?: string;
  /** Styles the main button as a destructive action. */
  destructive?: boolean;
  /** Destructive action offered below the form, behind a confirmation. */
  danger?: { label: string; title: string; description: string; onConfirm: () => void };
  /** Extra rows between the form and the destructive action. */
  children?: React.ReactNode;
}

/** Small admin sheet for renaming a gym or wall. */
export default function EditSheet({ title, description, fields, values, open, onOpenChange, onSave, saveLabel, destructive, danger, children }: Props) {
  const [draft, setDraft] = useState(values);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setDraft(values);
    // Reset only when the sheet opens, not on every background refresh of `values`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const secret = new Set(fields.filter((f) => f.type === "password").map((f) => f.key));
      await onSave(Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, secret.has(k) ? v : v.trim()])));
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const incomplete = fields.some((f) => f.required && !draft[f.key]?.trim());

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="ios-list">
            {fields.map((f) => (
              <Input
                key={f.key}
                aria-label={f.label}
                value={draft[f.key] ?? ""}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                placeholder={f.placeholder}
                required={f.required}
                type={f.type ?? "text"}
                minLength={f.minLength}
                autoComplete={f.autoComplete}
                maxLength={f.type === "password" ? 200 : 80}
              />
            ))}
          </div>
          <Button type="submit" size="lg" variant={destructive ? "destructive" : "default"} className="w-full" disabled={busy || incomplete}>
            {busy ? "Wird gespeichert…" : (saveLabel ?? "Sichern")}
          </Button>
        </form>
        {children}
        {danger && (
          <div className="ios-list">
            <ConfirmDelete title={danger.title} description={danger.description} onConfirm={danger.onConfirm}>
              <button type="button" className="text-danger flex h-11 w-full items-center justify-center text-[17px] active:bg-secondary">
                {danger.label}
              </button>
            </ConfirmDelete>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
