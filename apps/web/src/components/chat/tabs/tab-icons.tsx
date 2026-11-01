import {
  ChatCircleIcon,
  ListChecksIcon,
  NoteIcon,
  PaperclipIcon,
  PushPinIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { ConversationPanel } from "@/chat/chat-view";

export const TAB_ICONS: Record<ConversationPanel["kind"], ReactNode> = {
  messages: <ChatCircleIcon aria-hidden="true" />,
  files: <PaperclipIcon aria-hidden="true" />,
  pins: <PushPinIcon aria-hidden="true" />,
  canvas: <NoteIcon aria-hidden="true" />,
  list: <ListChecksIcon aria-hidden="true" />,
};
