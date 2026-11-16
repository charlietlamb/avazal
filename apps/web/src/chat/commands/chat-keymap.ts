import type {
  MessageTarget,
  MessageUi,
} from "@/chat/messages/message-ui-store";

export const CHAT_KEY_COMMANDS = {
  "chat.react": "react",
  "chat.thread": "thread",
  "chat.forward": "forward",
  "chat.save": "save",
  "chat.agent": "agent",
} as const;

export type ChatKeyCommand =
  (typeof CHAT_KEY_COMMANDS)[keyof typeof CHAT_KEY_COMMANDS];

export const commandTarget = (
  command: ChatKeyCommand,
  ui: MessageUi,
  newest: MessageTarget | null
): MessageTarget | null => {
  const pointed = ui.hovered ?? ui.active;
  return command === "thread" ? (pointed ?? newest) : pointed;
};
