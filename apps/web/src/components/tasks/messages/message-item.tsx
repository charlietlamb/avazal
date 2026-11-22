import type { Task, TaskRef } from "@avazal/schema/tasks/tasks";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { ArrowGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { useRefName } from "@/components/tasks/messages/message-refs";
import { useOpenRef } from "@/components/tasks/messages/use-message-jump";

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
  const open = useOpenRef(task, allowSlackFallback);
  return (
    <DropdownMenuItem
      onClick={(event) => open(refValue, event.metaKey || event.ctrlKey)}
    >
      <ArrowGlyph className="text-icon" />
      {glyph === "hash" ? `#${name}` : name}
    </DropdownMenuItem>
  );
}
