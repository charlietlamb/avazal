import type { ConversationId } from "@avazal/schema/chat/ids";
import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/overlays/context-menu";
import { DropdownMenuContent } from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { ConversationOpenItems } from "@/components/chat/channels/menus/conversation-open-items";

export function SidebarConversationMenu({
  children,
  conversationId,
  design,
  trigger,
}: {
  readonly children: ReactNode;
  readonly conversationId: ConversationId;
  readonly design: string;
  readonly trigger: ReactNode;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{trigger}</ContextMenuTrigger>
      <DropdownMenuContent className="w-65" data-design={design}>
        <ConversationOpenItems conversationId={conversationId} />
        {children}
      </DropdownMenuContent>
    </ContextMenu>
  );
}
