import type { MessageTarget, MessageUi } from "@/chat/message-ui-store";

export type ChatKeyCommand = "react" | "thread" | "escape";

const KEYMAP: Readonly<Record<string, ChatKeyCommand>> = {
  e: "react",
  r: "thread",
  t: "thread",
  escape: "escape",
};

export interface ChatKeyPress {
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly key: string;
  readonly metaKey: boolean;
}

export const chatCommand = (press: ChatKeyPress): ChatKeyCommand | null =>
  press.metaKey || press.ctrlKey || press.altKey
    ? null
    : (KEYMAP[press.key.toLowerCase()] ?? null);

export const commandTarget = (
  command: Exclude<ChatKeyCommand, "escape">,
  ui: MessageUi,
  newest: MessageTarget | null
): MessageTarget | null => {
  const pointed = ui.hovered ?? ui.active;
  return command === "react" ? pointed : (pointed ?? newest);
};
