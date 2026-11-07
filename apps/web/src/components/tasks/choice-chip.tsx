import type { ChoiceOption } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";

export function ChoiceChip({ option }: { readonly option: ChoiceOption }) {
  return (
    <span className="flex h-5.5 min-w-0 items-center gap-1.25 rounded-sm bg-chip px-1.75">
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-xs",
          option.color === null
            ? "inset-ring inset-ring-ink-faint"
            : "bg-ink-muted"
        )}
      />
      <span className="truncate font-medium text-ink-body text-xs">
        {option.label}
      </span>
    </span>
  );
}
