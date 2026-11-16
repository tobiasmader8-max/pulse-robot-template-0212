import { cn } from "@/lib/utils";

interface Props<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}

/** iOS segmented control with a thumb that slides to the chosen option. */
export default function Segmented<T extends string>({ value, onChange, options, label, className }: Props<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("relative grid auto-cols-fr grid-flow-col rounded-[9px] bg-secondary p-0.5", className)}
    >
      <span
        aria-hidden="true"
        className="segment-thumb absolute bottom-0.5 left-0.5 top-0.5 rounded-[7px] bg-[hsl(var(--segment))] shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)]"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn("tap relative h-8 rounded-[7px] px-2 text-[13px] font-medium", o.value === value && "font-semibold")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
