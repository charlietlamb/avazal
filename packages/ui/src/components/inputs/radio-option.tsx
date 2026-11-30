import { Radio } from "@avazal/ui/components/inputs/radio-group";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useId } from "react";

export function RadioOption({
  className,
  description,
  disabled = false,
  selected,
  title,
  value,
}: {
  readonly className?: string;
  readonly description: ReactNode;
  readonly disabled?: boolean;
  readonly selected: boolean;
  readonly title: string;
  readonly value: string;
}) {
  const id = useId();
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-2.5 px-3 py-2.5",
        selected && "bg-alpha-4",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
      htmlFor={id}
    >
      <Radio className="mt-0.5" disabled={disabled} id={id} value={value} />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium text-ink text-label">{title}</span>
        <span className="text-ink-muted text-xs">{description}</span>
      </span>
    </label>
  );
}
