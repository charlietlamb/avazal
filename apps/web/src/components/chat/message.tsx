import { MessageActionsLinkOut } from "@/components/chat/message/message-actions-link-out";
import { MessageAuthor } from "@/components/chat/message/message-author";
import { MessageAvatar } from "@/components/chat/message/message-avatar";
import { MessageBody } from "@/components/chat/message/message-body";
import { MessageBroadcast } from "@/components/chat/message/message-broadcast";
import { MessageContent } from "@/components/chat/message/message-content";
import { MessageEdited } from "@/components/chat/message/message-edited";
import { MessageGutter } from "@/components/chat/message/message-gutter";
import { MessageHeader } from "@/components/chat/message/message-header";
import { MessageHoverBar } from "@/components/chat/message/message-hover-bar";
import { MessageProvider } from "@/components/chat/message/message-provider";
import { MessageRow } from "@/components/chat/message/message-row";
import { MessageThread } from "@/components/chat/message/message-thread";
import { MessageTime } from "@/components/chat/message/message-time";

export const Message = Object.assign(MessageProvider, {
  ActionsLinkOut: MessageActionsLinkOut,
  Author: MessageAuthor,
  Avatar: MessageAvatar,
  Body: MessageBody,
  Broadcast: MessageBroadcast,
  Content: MessageContent,
  Edited: MessageEdited,
  Gutter: MessageGutter,
  Header: MessageHeader,
  HoverBar: MessageHoverBar,
  Row: MessageRow,
  Thread: MessageThread,
  Time: MessageTime,
});
