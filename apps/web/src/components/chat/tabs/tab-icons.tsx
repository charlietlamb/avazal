import {
  ChatCircleIcon,
  ListChecksIcon,
  NoteIcon,
  PaperclipIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { ConversationPanel } from "@/chat/view/chat-view";

export const TAB_ICONS: Record<ConversationPanel["kind"], ReactNode> = {
  messages: <ChatCircleIcon aria-hidden="true" />,
  files: <PaperclipIcon aria-hidden="true" />,
  canvas: <NoteIcon aria-hidden="true" />,
  list: <ListChecksIcon aria-hidden="true" />,
};
