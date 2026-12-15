import { MessageHoverBar } from "@/components/chat/message/hover-bar/message-hover-bar";
import { MessageAuthor } from "@/components/chat/message/layout/message-author";
import { MessageAvatar } from "@/components/chat/message/layout/message-avatar";
import { MessageBody } from "@/components/chat/message/layout/message-body";
import { MessageContent } from "@/components/chat/message/layout/message-content";
import { MessageDetails } from "@/components/chat/message/layout/message-details";
import { MessageGutter } from "@/components/chat/message/layout/message-gutter";
import { MessageHeader } from "@/components/chat/message/layout/message-header";
import { MessageRow } from "@/components/chat/message/layout/message-row";
import { MessageTime } from "@/components/chat/message/layout/message-time";
import { MessageEdited } from "@/components/chat/message/message-edited";
import { MessageProvider } from "@/components/chat/message/message-provider";
import { MessageThread } from "@/components/chat/message/threads/message-thread";

export const Message = Object.assign(MessageProvider, {
  Author: MessageAuthor,
  Avatar: MessageAvatar,
  Body: MessageBody,
  Content: MessageContent,
  Details: MessageDetails,
  Edited: MessageEdited,
  Gutter: MessageGutter,
  Header: MessageHeader,
  HoverBar: MessageHoverBar,
  Row: MessageRow,
  Thread: MessageThread,
  Time: MessageTime,
});
