import {
  ChatCircleIcon,
  type Icon,
  ListChecksIcon,
  NoteIcon,
  PaperclipIcon,
} from "@phosphor-icons/react";
import type { ConversationPanel } from "@/chat/view/chat-view";

export const TAB_ICONS: Record<ConversationPanel["kind"], Icon> = {
  messages: ChatCircleIcon,
  files: PaperclipIcon,
  canvas: NoteIcon,
  list: ListChecksIcon,
};
