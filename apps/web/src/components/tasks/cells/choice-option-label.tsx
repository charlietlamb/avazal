import type { ChoiceOption } from "@avazal/schema/tasks/tasks";
import {
  CheckCircleIcon,
  CircleDashedIcon,
  CircleHalfIcon,
  CircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { ChoiceDot } from "@/components/tasks/cells/choice-dot";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";
import { type ChoiceType, priorityLevel } from "@/tasks/cells/priority-level";

const STATUS_ICONS = {
  backlog: { Icon: CircleDashedIcon, tone: "text-ink-muted" },
  todo: { Icon: CircleIcon, tone: "text-ink-secondary" },
  doing: { Icon: CircleHalfIcon, tone: "text-attention" },
  done: { Icon: CheckCircleIcon, tone: "text-success" },
  canceled: { Icon: XCircleIcon, tone: "text-ink-faint" },
};

export function ChoiceOptionLabel({
  option,
  type,
}: {
  readonly option: ChoiceOption;
  readonly type: ChoiceType;
}) {
  const status = STATUS_ICONS[option.group ?? "todo"];
  const { Icon, tone } = status;
  let icon = <ChoiceDot option={option} />;
  if (type.variant === "priority") {
    icon = <PriorityBars level={priorityLevel(type, option.id)} />;
  } else if (type.variant === "status") {
    icon = <Icon aria-hidden className={tone} size={16} />;
  }
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="flex size-4 shrink-0 items-center justify-center">
        {icon}
      </span>
      <span className="truncate">{option.label}</span>
    </span>
  );
}
