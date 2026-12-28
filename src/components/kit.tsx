import { useId, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { fmt, parseNum } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

/** Zurück, auch wenn die Seite direkt geöffnet wurde und es keinen Verlauf gibt. */
export function useBack(fallback = "/") {
  const navigate = useNavigate();
  return () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }));
}

export function Page({ title, bar, back, onBack, action, children, className }: {
  title?: ReactNode; /** Eigener Inhalt der Kopfzeile statt Titel und Aktion */ bar?: ReactNode; back?: string; onBack?: () => void; action?: ReactNode; children: ReactNode; className?: string;
}) {
  const goBack = useBack(back);
  return (
    <main className={cn("mx-auto max-w-lg px-4 pb-32", className)}>
      {/* Deckend und fest, damit Inhalt beim Scrollen nicht unter der Statusleiste durchscheint. */}
      <header className="sticky top-0 z-30 -mx-4 bg-background px-4 pt-[env(safe-area-inset-top)]">
        {bar ?? <div className="flex min-h-14 items-center gap-1 py-2">
        {(back || onBack) && (
          <button type="button" onClick={onBack ?? goBack} aria-label="Zurück" className="-ml-3 grid size-11 shrink-0 place-items-center rounded-lg">
            <ChevronLeft className="size-6" strokeWidth={1.5} />
          </button>
        )}
        <h1 className="min-w-0 flex-1 break-words text-2xl font-semibold leading-tight">{title}</h1>
        {action}
        </div>}
      </header>
      {children}
    </main>
  );
}

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("rounded-2xl border bg-card p-4", className)} {...p} />
);

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mt-6", className)}>
      <div className="mb-2 flex min-h-8 items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const TextButton = ({ className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={cn("-mx-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-needle disabled:opacity-50", className)} {...p} />
);

export const Hint = ({ children, tone }: { children: ReactNode; tone?: "warn" }) => (
  <p role={tone === "warn" ? "alert" : undefined} className={cn("text-sm leading-5 text-muted-foreground", tone === "warn" && "border-l-2 border-needle pl-3 text-foreground")}>{children}</p>
);

export function Field({ label, suffix, hint, ...p }: { label: string; suffix?: string; hint?: string } & React.ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-muted-foreground">{label}</label>
      <div className="relative">
        <Input id={id} aria-describedby={hint ? `${id}-h` : undefined} autoComplete="off" {...p}
          className={cn("h-12 rounded-lg bg-card text-base md:text-base", suffix && "pr-16", p.className)} />
        {suffix && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{suffix}</span>}
      </div>
      {hint && <p id={`${id}-h`} className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

export const numText = (n: number | undefined) => (n === undefined ? "" : String(Math.round(n * 1000) / 1000).replace(".", ","));

/** Zahlenfeld mit Dezimalkomma. Meldet undefined, solange der Inhalt keine gültige Zahl ist. */
export function NumField({ value, onValue, ...p }: { value: number | undefined; onValue: (n: number | undefined) => void } & Omit<React.ComponentProps<typeof Field>, "value" | "onChange">) {
  const [text, setText] = useState(() => numText(value));
  // Änderungen von außen übernehmen, die eigene Eingabe ("1,") aber nicht umschreiben.
  if (parseNum(text) !== value && !(value === undefined && text !== "")) setText(numText(value));
  return (
    <Field inputMode="decimal" {...p} value={text}
      aria-invalid={text !== "" && parseNum(text) === undefined}
      onChange={(e) => { setText(e.target.value); onValue(parseNum(e.target.value)); }} />
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange, stacked, hideLabel }: {
  label: string; value: T; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void; stacked?: boolean; hideLabel?: boolean;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={hideLabel ? "sr-only" : "mb-1 text-sm text-muted-foreground"}>{label}</legend>
      <div className={cn(stacked ? "grid gap-2" : "flex w-fit max-w-full rounded-lg bg-muted p-0.5")}>
        {options.map((o) => (
          <label key={o.value} className={cn(
            "relative cursor-pointer rounded-md transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
            stacked ? "flex min-h-14 flex-col justify-center rounded-lg border bg-card px-4 py-2 has-[:checked]:border-foreground"
              : "grid min-h-8 min-w-0 place-items-center px-2.5 text-center text-sm font-medium text-muted-foreground has-[:checked]:bg-card has-[:checked]:text-foreground dark:has-[:checked]:bg-foreground/20")}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} className={cn("absolute inset-x-0 h-auto cursor-pointer opacity-0", stacked ? "inset-y-0" : "-inset-y-1.5")} />
            <span className={cn(stacked && "font-medium")}>{o.label}</span>
            {o.hint && <span className="text-sm text-muted-foreground">{o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Auswahl als Aufklappmenü, auf dem iPhone mit dem Menü des Systems. */
export function Select<T extends string>({ label, value, options, onChange, inline }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; inline?: boolean }) {
  return (
    <label className={cn("block", inline && "flex items-center gap-3")}>
      <span className={cn("text-sm text-muted-foreground", !inline && "mb-1 block")}>{label}</span>
      <span className="relative block min-w-0 flex-1">
        <select value={value} onChange={(e) => onChange(e.target.value as T)} className="h-11 w-full appearance-none truncate rounded-lg border bg-card pl-3 pr-9 text-base font-medium">
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-3.5 size-4 text-muted-foreground" strokeWidth={1.5} />
      </span>
    </label>
  );
}

export function Meter({ label, value, max, unit = "g", detail }: { label: string; value: number | undefined; max: number; unit?: string; detail?: string }) {
  const pct = max > 0 ? Math.min(100, ((value ?? 0) / max) * 100) : 0;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {value === undefined ? "keine Angabe" : detail ?? <><span className="font-medium text-foreground">{fmt(value)}</span> / {fmt(max)} {unit}</>}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function NoticeEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed px-4 py-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
