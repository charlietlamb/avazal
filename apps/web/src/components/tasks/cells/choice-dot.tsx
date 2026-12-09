import type { ChoiceOption } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";

export function ChoiceDot({
  option,
}: {
  readonly option: Pick<ChoiceOption, "color">;
}) {
  return (
    <span
      className={cn(
        "size-1.5 shrink-0 rounded-xs",
        option.color === null
          ? "inset-ring inset-ring-ink-faint"
          : "bg-ink-muted"
      )}
    />
  );
}
