import type { FieldType } from "@avazal/schema/tasks";
import { ChoiceChip } from "@/components/tasks/choice-chip";
import { PriorityBars } from "@/components/tasks/priority-bars";

type ChoiceType = Extract<FieldType, { readonly _tag: "Choice" }>;

const PRIORITY_LEVELS = 3;
const VISIBLE_CHIPS = 2;

const priorityLevel = (type: ChoiceType, id: string) => {
  const index = type.options.findIndex((option) => option.id === id);
  return index === -1 ? 0 : Math.max(0, PRIORITY_LEVELS - index);
};

export function ChoiceView({
  ids,
  type,
}: {
  readonly ids: readonly string[];
  readonly type: ChoiceType;
}) {
  const options = type.options.filter((option) => ids.includes(option.id));
  const [first] = options;
  if (type.variant === "priority" && first !== undefined) {
    return (
      <span className="flex min-w-0 items-center gap-2">
        <PriorityBars level={priorityLevel(type, first.id)} />
        <span className="truncate text-ink-body text-label">{first.label}</span>
      </span>
    );
  }
  const overflow = options.length - VISIBLE_CHIPS;
  return (
    <span className="flex min-w-0 items-center gap-1">
      {options.slice(0, VISIBLE_CHIPS).map((option) => (
        <ChoiceChip key={option.id} option={option} />
      ))}
      {overflow > 0 ? (
        <span className="text-ink-subtle text-xs">+{overflow}</span>
      ) : null}
    </span>
  );
}
