import { cn } from "@avazal/ui/lib/utils";

export function SegmentedSwitch<Value extends string>({
  label,
  labels,
  onChange,
  options,
  value,
}: {
  readonly label: string;
  readonly labels: Readonly<Record<Value, string>>;
  readonly onChange: (value: Value) => void;
  readonly options: readonly Value[];
  readonly value: Value;
}) {
  return (
    <fieldset
      aria-label={label}
      className="flex items-center gap-0.5 rounded-control bg-alpha-4 p-0.5 ring-1 ring-border ring-inset"
    >
      {options.map((option) => (
        <button
          aria-pressed={option === value}
          className={cn(
            "h-6 rounded-item px-2.5 font-medium text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
            option === value
              ? "bg-selected text-ink"
              : "text-ink-muted hover:text-ink"
          )}
          key={option}
          onClick={() => onChange(option)}
          type="button"
        >
          {labels[option]}
        </button>
      ))}
    </fieldset>
  );
}
