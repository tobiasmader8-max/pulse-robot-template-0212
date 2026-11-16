import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/holds";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface Field {
  key: string;
  label: string;
  placeholder: string;
  required?: boolean;
}

interface Props {
  title: string;
  description: string;
  fields: Field[];
  values: Record<string, string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (values: Record<string, string>) => Promise<unknown>;
}

/** Small admin sheet for renaming a gym or wall. */
export default function EditSheet({ title, description, fields, values, open, onOpenChange, onSave }: Props) {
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
      await onSave(Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])));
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
                maxLength={80}
              />
            ))}
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={busy || incomplete}>
            {busy ? "Wird gespeichert…" : "Sichern"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
