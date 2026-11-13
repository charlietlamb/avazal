import { MessageActionsLinkOut } from "@/components/chat/message/hover-bar/message-actions-link-out";
import { MessageHoverBar } from "@/components/chat/message/hover-bar/message-hover-bar";
import { MessageAuthor } from "@/components/chat/message/layout/message-author";
import { MessageAvatar } from "@/components/chat/message/layout/message-avatar";
import { MessageBody } from "@/components/chat/message/layout/message-body";
import { MessageContent } from "@/components/chat/message/layout/message-content";
import { MessageGutter } from "@/components/chat/message/layout/message-gutter";
import { MessageHeader } from "@/components/chat/message/layout/message-header";
import { MessageRow } from "@/components/chat/message/layout/message-row";
import { MessageTime } from "@/components/chat/message/layout/message-time";
import { MessageBroadcast } from "@/components/chat/message/message-broadcast";
import { MessageEdited } from "@/components/chat/message/message-edited";
import { MessageProvider } from "@/components/chat/message/message-provider";
import { MessageRuns } from "@/components/chat/message/message-runs";
import { MessageThread } from "@/components/chat/message/threads/message-thread";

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
  Runs: MessageRuns,
  Thread: MessageThread,
  Time: MessageTime,
});
