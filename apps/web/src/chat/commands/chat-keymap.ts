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

interface Fallbacks {
  readonly newest: MessageTarget | null;
  readonly threadRoot: MessageTarget | null;
}

const fallbackOf = (command: ChatKeyCommand, fallbacks: Fallbacks) => {
  switch (command) {
    case "thread":
      return fallbacks.newest;
    case "agent":
      return fallbacks.threadRoot;
    default:
      return null;
  }
};

export const commandTarget = (
  command: ChatKeyCommand,
  ui: MessageUi,
  fallbacks: Fallbacks
): MessageTarget | null =>
  ui.hovered ?? ui.active ?? fallbackOf(command, fallbacks);
