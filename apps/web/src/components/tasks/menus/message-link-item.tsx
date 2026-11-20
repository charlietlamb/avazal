import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { ChatCircleIcon } from "@phosphor-icons/react";
import { useRefName } from "@/components/tasks/messages/message-refs";
import { refLabel } from "@/tasks/links/ref-label";

export function MessageLinkItem({
  onLink,
  refValue,
}: {
  readonly onLink: (ref: TaskRef) => void;
  readonly refValue: TaskRef;
}) {
  const name = useRefName(refValue);
  return (
    <DropdownMenuItem onClick={() => onLink(refValue)}>
      <ChatCircleIcon />
      <span className="min-w-0 flex-1 truncate">Link this message</span>
      <span className={`${MENU_HINT} max-w-32`}>{refLabel(name)}</span>
    </DropdownMenuItem>
  );
}
