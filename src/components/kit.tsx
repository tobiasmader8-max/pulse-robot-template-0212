import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as Menu from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronLeft, ChevronsUpDown, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { fmt, parseNum } from "@/lib/nutrition";
import { SheetTitle, useSheet } from "@/components/sheet";
import { useKeyboard } from "@/components/use-keyboard";
import { cn } from "@/lib/utils";

/** Zurück, auch wenn die Seite direkt geöffnet wurde und es keinen Verlauf gibt. */
export function useBack(fallback = "/") {
  const navigate = useNavigate();
  return () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }));
}

const TitleRow = ({ start, title, subtitle, action, sheet }: { start: ReactNode; title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; sheet?: boolean }) => {
  const heading = <h1 className="line-clamp-3 text-balance break-words text-xl font-semibold leading-6">{title}</h1>;
  return (
  <div className="grid min-h-14 grid-cols-[minmax(2.75rem,1fr)_minmax(0,auto)_minmax(2.75rem,1fr)] items-center py-1">
    {start}
    <div className="min-w-0 text-center">
      {/* So heißt das Fenster für VoiceOver wie sein Inhalt. */}
      {sheet ? <SheetTitle asChild>{heading}</SheetTitle> : heading}
      {subtitle && <p aria-live="polite" className="truncate text-sm leading-5 text-muted-foreground">{subtitle}</p>}
    </div>
    <div className="-mr-3 justify-self-end">{action}</div>
  </div>
  );
};

export function Page({ title, subtitle, bar, back, onBack, action, children, className }: {
  title?: ReactNode; subtitle?: ReactNode; /** Eigener Inhalt der Kopfzeile statt Titel und Aktion */ bar?: ReactNode; back?: string; onBack?: () => void; action?: ReactNode; children: ReactNode; className?: string;
}) {
  const goBack = useBack(back);
  const sheet = useSheet();
  const typing = useKeyboard();
  const named = sheet?.named;
  useLayoutEffect(() => {
    named?.(true);
    return () => named?.(false);
  }, [named]);
  if (sheet)
    return (
      <>
        <header className="shrink-0 px-4 pt-2">
          <div aria-hidden className="mx-auto h-1 w-9 rounded-full bg-foreground/25" />
          <TitleRow sheet title={title} subtitle={subtitle} action={action}
            start={<button type="button" onClick={sheet.close} aria-label="Schließen" className="-ml-3 grid size-11 place-items-center rounded-lg"><X className="size-6" strokeWidth={1.5} /></button>} />
        </header>
        <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+2rem)]", typing && "pb-[50vh]", className)}>{children}</div>
      </>
    );
  return (
    <main className={cn("mx-auto max-w-lg px-4 pb-32", className)}>
      {/* Deckend und fest, damit Inhalt beim Scrollen nicht unter der Statusleiste durchscheint. */}
      <header className="sticky top-0 z-30 -mx-4 bg-background px-4 pt-[env(safe-area-inset-top)]">
        {bar ?? (back || onBack ? (
          <TitleRow title={title} subtitle={subtitle} action={action} start={
            <button type="button" onClick={onBack ?? goBack} aria-label="Zurück" className="-ml-3 grid size-11 place-items-center rounded-lg">
              <ChevronLeft className="size-6" strokeWidth={1.5} />
            </button>} />
        ) : <div className="flex min-h-14 items-center gap-1 py-2">
        <h1 className="min-w-0 flex-1 break-words text-2xl font-semibold leading-tight">{title}</h1>
        {action}
        </div>)}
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
        <h2 className="text-lg font-semibold leading-6">{title}</h2>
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

/** row: Beschriftung links, Eingabe rechts, als Zeile einer Liste. error: Was an der Eingabe nicht stimmt, steht direkt darunter. */
export function Field({ label, suffix, hint, error, row, hideLabel, ...p }: { label: string; suffix?: string; hint?: string; error?: string; row?: boolean; hideLabel?: boolean } & React.ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className={cn(row && "flex min-h-14 min-w-0 flex-1 flex-wrap items-center gap-x-3")}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : row ? "min-w-0 flex-1 break-words leading-5" : "mb-1 block text-sm text-muted-foreground"}>{label}</label>
      <div className={cn("relative", row && "w-28 shrink-0")}>
        <Input id={id} autoComplete="off" {...p} aria-invalid={error ? true : p["aria-invalid"]} aria-describedby={error ? `${id}-e` : hint ? `${id}-h` : undefined}
          className={cn("h-12 rounded-lg bg-card text-base md:text-base", suffix && "pr-16", row && "h-10 pr-12 text-right tabular-nums md:text-base", p.className, error && "border-2 border-destructive")} />
        {suffix && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{suffix}</span>}
      </div>
      {error && <p id={`${id}-e`} role="alert" className={cn("mt-1 text-sm text-destructive", row && "mb-2 mt-0 w-full text-right")}>{error}</p>}
      {hint && <p id={`${id}-h`} className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

export const numText = (n: number | undefined) => (n === undefined ? "" : String(Math.round(n * 1000) / 1000).replace(".", ","));

/** Zahlenfeld mit Dezimalkomma. Meldet undefined, solange der Inhalt keine gültige Zahl ist. Antippen markiert den alten Wert, damit man ihn direkt überschreibt. */
export function NumField({ value, onValue, max, error, ...p }: { value: number | undefined; max?: number; onValue: (n: number | undefined) => void } & Omit<React.ComponentProps<typeof Field>, "value" | "onChange" | "max">) {
  const [text, setText] = useState(() => numText(value));
  // Änderungen von außen übernehmen, die eigene Eingabe ("1,") aber nicht umschreiben.
  // Der Vergleich mit dem gerundeten Text verhindert eine Endlosschleife bei Werten mit mehr als drei Nachkommastellen.
  if (parseNum(text) !== value && text !== numText(value) && !(value === undefined && text !== "")) setText(numText(value));
  const n = parseNum(text);
  const problem = text.trim() !== "" && n === undefined ? "Bitte eine Zahl eingeben" : max !== undefined && n !== undefined && n > max ? `Höchstens ${fmt(max)} ${p.suffix ?? ""}`.trim() : error;
  return (
    <Field inputMode="decimal" {...p} value={text} error={problem}
      onFocus={(e) => { e.target.select(); p.onFocus?.(e); }}
      onChange={(e) => { setText(e.target.value); onValue(parseNum(e.target.value)); }} />
  );
}

type Option<T> = { value: T; label: string; hint?: string; /** Farbpunkt, färbt auch die Markierung */ color?: string };

/** Auswahl als Kapsel. Die Markierung gleitet wie in der Navigationsleiste. stacked: untereinander mit Erklärung. */
export function Choice<T extends string | number>({ label, value, options, onChange, stacked, hideLabel, wide }: {
  label: string; value: T; options: Option<T>[]; onChange: (v: T) => void; stacked?: boolean; hideLabel?: boolean; wide?: boolean;
}) {
  const name = useId();
  const box = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ left: number; width: number }>();
  const picked = options.findIndex((o) => o.value === value), color = options[picked]?.color;
  const names = options.map((o) => o.label).join();
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || stacked) return;
    const measure = () => {
      const l = el.querySelectorAll<HTMLElement>("label")[picked];
      const next = l && { left: l.offsetLeft, width: l.offsetWidth };
      setMark((old) => (old?.left === next?.left && old?.width === next?.width ? old : next));
    };
    measure();
    // Breite ändert sich beim Drehen und sobald die Schrift geladen ist.
    const watch = new ResizeObserver(measure);
    el.querySelectorAll("label").forEach((l) => watch.observe(l));
    return () => watch.disconnect();
  }, [picked, stacked, names]);
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-1 text-sm text-muted-foreground"}>{label}</legend>
      <div ref={box} className={cn(stacked ? "grid gap-2" : "relative isolate flex max-w-full rounded-full border bg-card p-1 shadow-sm", !stacked && (wide ? "w-full" : "w-fit"))}>
        {mark && !stacked && (
          <div aria-hidden className="absolute inset-y-1 left-0 -z-10 rounded-full bg-foreground/10 transition-[transform,width,background-color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] forced-colors:border"
            style={{ width: mark.width, transform: `translateX(${mark.left}px)`, backgroundColor: color && `color-mix(in srgb, ${color} 18%, transparent)` }} />
        )}
        {options.map((o) => (
          <label key={o.value} className={cn(
            "relative cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
            stacked ? "flex min-h-14 flex-col justify-center rounded-lg border bg-card px-4 py-2 has-[:checked]:border-foreground"
              : "flex min-h-8 min-w-0 items-center justify-center gap-1.5 rounded-full px-3 text-center text-sm font-medium text-muted-foreground has-[:checked]:text-foreground", wide && !stacked && "min-h-9 flex-auto px-2 max-[359px]:px-1.5", o.color && "px-1.5", o.hint && !stacked && "flex-col gap-0 py-1 leading-tight")}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} className={cn("absolute inset-x-0 h-auto cursor-pointer opacity-0", stacked ? "inset-y-0" : "-inset-y-1.5")} />
            {o.color && <span aria-hidden className="size-2 shrink-0 rounded-full max-[359px]:hidden" style={{ background: o.color }} />}
            <span className={cn(stacked && "font-medium")}>{o.label}</span>
            {o.hint && <span className="text-sm text-muted-foreground">{o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Aussehen aller Glasmenüs */
export const MENU = "glass z-50 max-w-[calc(100vw-1.5rem)] rounded-2xl p-1 text-foreground [--glass-fill:0.86] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95";
export const MENU_ITEM = "relative flex min-h-11 cursor-pointer select-none items-center rounded-xl py-2 text-base outline-none data-[highlighted]:bg-foreground/10";

/** Aufklappmenü aus Glas. inline: schwebende Kapsel ohne sichtbare Beschriftung, sonst ein Feld im Formular. */
export function Select<T extends string>({ label, value, options, onChange, inline, placeholder }: { label: string; value: T | ""; /** Anzeige, solange nichts gewählt ist */ placeholder?: string; options: { value: T; label: string }[]; onChange: (v: T) => void; inline?: boolean }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label id={`${id}-l`} htmlFor={id} className={inline ? "sr-only" : "mb-1 block text-sm text-muted-foreground"}>{label}</label>
      <Menu.Root value={value} onValueChange={(v) => onChange(v as T)}>
        <Menu.Trigger id={id} aria-labelledby={`${id}-l ${id}-v`} className={cn("flex items-center gap-2 text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-ring",
          inline ? cn("glass h-11 max-w-full rounded-full pl-5 pr-4", value && "font-medium") : "h-12 w-full rounded-lg border border-input bg-card px-3")}>
          <span id={`${id}-v`} className="min-w-0 flex-1 truncate"><Menu.Value placeholder={placeholder} /></span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0" strokeWidth={1.5} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content position="popper" align={inline ? "center" : "start"} sideOffset={8} collisionPadding={12}
            className={cn(MENU, "max-h-[min(24rem,var(--radix-select-content-available-height))] origin-[var(--radix-select-content-transform-origin)] overflow-hidden",
              inline ? "min-w-60" : "w-[var(--radix-select-trigger-width)]")}>
            <Menu.Viewport>
              {options.map((o) => (
                <Menu.Item key={o.value} value={o.value} className={cn(MENU_ITEM, "pl-10 pr-3 data-[state=checked]:font-medium")}>
                  <Menu.ItemIndicator className="absolute left-3"><Check aria-hidden className="size-4" strokeWidth={2} /></Menu.ItemIndicator>
                  <Menu.ItemText>{o.label}</Menu.ItemText>
                </Menu.Item>
              ))}
            </Menu.Viewport>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}

/** Große Zahl oben in einer Karte. */
export const Total = ({ kcal, detail }: { kcal?: number; detail?: string }) => (
  <p className="text-5xl font-semibold leading-none">{kcal === undefined ? "–" : fmt(kcal)}<span className="ml-2 text-base font-normal text-muted-foreground">kcal {detail}</span></p>
);

/** Knopf mit Symbol über dem Text, für mehrere gleichwertige Wege nebeneinander. */
export const TILE = "h-auto min-h-16 rounded-2xl flex-col gap-1.5 whitespace-normal px-1 py-2.5 text-center leading-tight [&_svg]:size-5";

export const Fold = ({ title, children, className }: { title: string; children: ReactNode; className?: string }) => (
  <details className={cn("group", className)}>
    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg [&::-webkit-details-marker]:hidden">
      {title}<ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" strokeWidth={1.5} />
    </summary>
    <div className="pb-3">{children}</div>
  </details>
);

export function Meter({ label, value, max, unit = "g", note }: { label: string; value: number | undefined; max: number; unit?: string; note?: string }) {
  const pct = max > 0 ? Math.min(100, ((value ?? 0) / max) * 100) : 0;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {value === undefined ? "keine Angabe" : <><span className="font-medium text-foreground">{fmt(value)}</span> / {fmt(max)} {unit}</>}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
      </div>
      {note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

export function NoticeEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card px-4 py-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
