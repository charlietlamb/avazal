import type { ChoiceOption } from "@avazal/schema/tasks/tasks";
import { ChoiceDot } from "@/components/tasks/cells/choice-dot";

export function ChoiceChip({ option }: { readonly option: ChoiceOption }) {
  return (
    <span
      className="flex h-5.5 min-w-0 items-center gap-1.25 rounded-sm bg-chip px-1.75"
      data-design="choice-chip"
    >
      <ChoiceDot option={option} />
      <span className="truncate font-medium text-ink-body text-xs">
        {option.label}
      </span>
    </span>
  );
}
