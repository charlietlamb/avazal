import { CopyIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";

export function CopyTextItem() {
  const { actions, state } = useMessage();
  if (state.message.content.blocks.length === 0) {
    return null;
  }
  return (
    <MessageMenuItem onSelect={() => actions?.api.copyText(state.message)}>
      <MessageMenuIcon>
        <CopyIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>Copy text</MessageMenuLabel>
    </MessageMenuItem>
  );
}
