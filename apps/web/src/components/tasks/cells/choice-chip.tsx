import type { ChoiceOption } from "@avazal/schema/tasks/tasks";
import type { ReactNode } from "react";
import { ChoiceDot } from "@/components/tasks/cells/choice-dot";

export function ChoiceChip({
  icon,
  option,
}: {
  readonly icon?: ReactNode;
  readonly option: Pick<ChoiceOption, "label" | "color">;
}) {
  return (
    <span
      className="flex h-5.5 min-w-0 items-center gap-1.25 rounded-sm bg-chip px-1.75"
      data-design="choice-chip"
    >
      {icon ?? <ChoiceDot option={option} />}
      <span className="truncate font-medium text-ink-body text-xs">
        {option.label}
      </span>
    </span>
  );
}
