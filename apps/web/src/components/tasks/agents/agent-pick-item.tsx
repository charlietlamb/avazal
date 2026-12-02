import type { AgentChoice } from "@avazal/schema/tasks/agent-claim";
import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { pickMeta, pickName } from "@/tasks/agents/agent-pick";

export function AgentPickItem({
  checked,
  choice,
  nested = false,
  onPick,
}: {
  readonly checked: boolean;
  readonly choice: AgentChoice;
  readonly nested?: boolean;
  readonly onPick: (choice: AgentChoice) => void;
}) {
  const meta = pickMeta(choice, nested);
  return (
    <DropdownMenuCheckboxItem
      checked={checked}
      onCheckedChange={() => onPick(choice)}
      title={pickName(choice, nested)}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <AgentAvatar profile={choice.profile} />
        <span className="truncate">{pickName(choice, nested)}</span>
        {meta === null ? null : (
          <span className="ml-auto shrink-0 truncate text-ink-muted text-xs">
            {meta}
          </span>
        )}
      </span>
    </DropdownMenuCheckboxItem>
  );
}
