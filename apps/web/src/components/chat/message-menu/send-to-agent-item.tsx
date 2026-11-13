import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";
import { AgentsIcon } from "@/components/icons/agents-icon";

export function SendToAgentItem() {
  const { actions } = useMessage();
  return (
    <MessageMenuItem onSelect={() => actions?.setOverlay("agent", true)}>
      <MessageMenuIcon>
        <AgentsIcon className="size-3.5" />
      </MessageMenuIcon>
      <MessageMenuLabel>Send to agent…</MessageMenuLabel>
    </MessageMenuItem>
  );
}
