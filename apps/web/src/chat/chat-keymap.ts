import type { MessageTarget, MessageUi } from "@/chat/message-ui-store";
import { hasCommandModifier, type KeyPress } from "@/lib/modifier-keys";

export type ChatKeyCommand = "react" | "thread" | "escape";

const KEYMAP: Readonly<Record<string, ChatKeyCommand>> = {
  e: "react",
  r: "thread",
  t: "thread",
  escape: "escape",
};

export const chatCommand = (
  press: Omit<KeyPress, "shiftKey">
): ChatKeyCommand | null =>
  hasCommandModifier(press) ? null : (KEYMAP[press.key.toLowerCase()] ?? null);

export const commandTarget = (
  command: Exclude<ChatKeyCommand, "escape">,
  ui: MessageUi,
  newest: MessageTarget | null
): MessageTarget | null => {
  const pointed = ui.hovered ?? ui.active;
  return command === "react" ? pointed : (pointed ?? newest);
};
