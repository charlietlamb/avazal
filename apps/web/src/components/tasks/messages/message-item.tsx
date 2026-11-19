import type { Task, TaskRef } from "@avazal/schema/tasks/tasks";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { useRefName } from "@/components/tasks/messages/message-refs";
import { useMessageJump } from "@/components/tasks/messages/use-message-jump";
import { ArrowGlyph } from "@/components/tasks/table/sheet-icons";

export function MessageItem({
  allowSlackFallback,
  refValue,
  task,
}: {
  readonly allowSlackFallback: boolean;
  readonly refValue: TaskRef;
  readonly task: Task;
}) {
  const { glyph, name } = useRefName(refValue);
  const jump = useMessageJump(allowSlackFallback);
  return (
    <DropdownMenuItem
      onClick={(event) => jump(task, refValue, event.metaKey || event.ctrlKey)}
    >
      <ArrowGlyph className="text-icon" />
      {glyph === "hash" ? `#${name}` : name}
    </DropdownMenuItem>
  );
}
