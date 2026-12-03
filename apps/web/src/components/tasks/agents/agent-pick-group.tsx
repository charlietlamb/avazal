import type { AgentChoice } from "@avazal/schema/tasks/agent-claim";
import {
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { LinkSimpleIcon, RobotIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { AgentMark } from "@/components/agents/agent-mark";
import { AgentPickItem } from "@/components/tasks/agents/agent-pick-item";
import { choiceId } from "@/tasks/agents/agent-claim";
import type { PickGroup } from "@/tasks/agents/agent-pick";

function PickSub({
  children,
  icon,
  label,
  meta,
}: {
  readonly children: ReactNode;
  readonly icon: ReactNode;
  readonly label: string;
  readonly meta: string | null;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {icon}
          <span className="truncate">{label}</span>
          {meta === null ? null : (
            <span className="ml-auto shrink-0 truncate text-ink-muted text-xs">
              {meta}
            </span>
          )}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-h-80 w-65 overflow-y-auto">
        {children}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

export function AgentPickGroup({
  group,
  held,
  onPick,
}: {
  readonly group: PickGroup;
  readonly held: string | null;
  readonly onPick: (choice: AgentChoice) => void;
}) {
  const item = (choice: AgentChoice, nested: boolean) => (
    <AgentPickItem
      checked={choiceId(choice) === held}
      choice={choice}
      key={choiceId(choice)}
      nested={nested}
      onPick={onPick}
    />
  );
  const [only] = group.choices;
  if (
    only !== undefined &&
    group.choices.length === 1 &&
    group.threads.length === 0
  ) {
    return item(only, false);
  }
  return (
    <PickSub
      icon={
        group.harness === null ? (
          <RobotIcon aria-hidden className="size-4 shrink-0 text-icon" />
        ) : (
          <AgentMark harness={group.harness} size={16} />
        )
      }
      label={group.name}
      meta={group.meta}
    >
      {group.choices.map((choice) => item(choice, true))}
      {group.threads.length === 0 ? null : (
        <>
          {group.choices.length === 0 ? null : <DropdownMenuSeparator />}
          <PickSub
            icon={
              <LinkSimpleIcon
                aria-hidden
                className="size-4 shrink-0 text-icon"
              />
            }
            label="Link existing thread"
            meta={String(group.threads.length)}
          >
            {group.threads.map((choice) => item(choice, true))}
          </PickSub>
        </>
      )}
    </PickSub>
  );
}
