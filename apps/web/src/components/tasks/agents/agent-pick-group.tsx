import type { AgentChoice } from "@avazal/schema/tasks/agent-claim";
import {
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { RobotIcon } from "@phosphor-icons/react";
import { AgentMark } from "@/components/agents/agent-mark";
import { AgentPickItem } from "@/components/tasks/agents/agent-pick-item";
import { choiceId } from "@/tasks/agents/agent-claim";
import type { PickGroup } from "@/tasks/agents/agent-pick";

export function AgentPickGroup({
  group,
  held,
  onPick,
}: {
  readonly group: PickGroup;
  readonly held: string | null;
  readonly onPick: (choice: AgentChoice) => void;
}) {
  const [only] = group.choices;
  if (only !== undefined && group.choices.length === 1) {
    return (
      <AgentPickItem
        checked={choiceId(only) === held}
        choice={only}
        onPick={onPick}
      />
    );
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {group.harness === null ? (
            <RobotIcon aria-hidden className="size-4 shrink-0 text-icon" />
          ) : (
            <AgentMark harness={group.harness} size={16} />
          )}
          <span className="truncate">{group.name}</span>
          {group.meta === null ? null : (
            <span className="ml-auto shrink-0 truncate text-ink-muted text-xs">
              {group.meta}
            </span>
          )}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-65">
        {group.choices.map((choice) => (
          <AgentPickItem
            checked={choiceId(choice) === held}
            choice={choice}
            key={choiceId(choice)}
            nested
            onPick={onPick}
          />
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
