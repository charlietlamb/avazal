import { Radio } from "@avazal/ui/components/inputs/radio-group";
import { cn } from "@avazal/ui/lib/utils";

export function PostingOption({
  description,
  disabled = false,
  selected,
  title,
  value,
}: {
  readonly description: string;
  readonly disabled?: boolean;
  readonly selected: boolean;
  readonly title: string;
  readonly value: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-2.5 px-3 py-2.5",
        selected && "bg-alpha-4",
        disabled && "cursor-not-allowed opacity-50"
      )}
      htmlFor={`posting-${value}`}
    >
      <Radio
        className="mt-0.5"
        disabled={disabled}
        id={`posting-${value}`}
        value={value}
      />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium text-ink text-label">{title}</span>
        <span className="text-ink-muted text-xs">{description}</span>
      </span>
    </label>
  );
}
