import { CopyLinkItem } from "@/components/chat/message-menu/copy-link-item";
import { CopyTextItem } from "@/components/chat/message-menu/copy-text-item";
import { CreateItemItem } from "@/components/chat/message-menu/create-item-item";
import { DeleteItem } from "@/components/chat/message-menu/delete-item";
import { EditItem } from "@/components/chat/message-menu/edit-item";
import { ForwardItem } from "@/components/chat/message-menu/forward-item";
import { MarkUnreadItem } from "@/components/chat/message-menu/mark-unread-item";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";
import { MessageMenuNote } from "@/components/chat/message-menu/message-menu-note";
import { MessageMenuRoot } from "@/components/chat/message-menu/message-menu-root";
import { OpenInProviderItem } from "@/components/chat/message-menu/open-in-provider-item";
import { PinItem } from "@/components/chat/message-menu/pin-item";
import { RemindItem } from "@/components/chat/message-menu/remind-item";
import { SaveItem } from "@/components/chat/message-menu/save-item";
import { SendToAgentItem } from "@/components/chat/message-menu/send-to-agent-item";

export const MessageMenu = Object.assign(MessageMenuRoot, {
  CopyLink: CopyLinkItem,
  CopyText: CopyTextItem,
  CreateItem: CreateItemItem,
  Delete: DeleteItem,
  Edit: EditItem,
  Forward: ForwardItem,
  Icon: MessageMenuIcon,
  Item: MessageMenuItem,
  Label: MessageMenuLabel,
  MarkUnread: MarkUnreadItem,
  Note: MessageMenuNote,
  OpenInProvider: OpenInProviderItem,
  Pin: PinItem,
  Remind: RemindItem,
  Save: SaveItem,
  SendToAgent: SendToAgentItem,
});
