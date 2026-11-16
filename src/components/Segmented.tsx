import { cn } from "@/lib/utils";

interface Props<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}

/** iOS segmented control. */
export default function Segmented<T extends string>({ value, onChange, options, label, className }: Props<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("grid auto-cols-fr grid-flow-col rounded-[9px] bg-secondary p-0.5", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 rounded-[7px] px-2 text-[13px] font-medium transition-colors",
            o.value === value && "bg-[hsl(var(--segment))] font-semibold shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
