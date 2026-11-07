import type {
  MessageTarget,
  MessageUi,
} from "@/chat/messages/message-ui-store";
import { hasCommandModifier, type KeyPress } from "@/lib/input/modifier-keys";

export type ChatKeyCommand = "react" | "thread" | "forward" | "save" | "escape";

const KEYMAP: Readonly<Record<string, ChatKeyCommand>> = {
  a: "save",
  e: "react",
  f: "forward",
  r: "react",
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
  return command === "thread" ? (pointed ?? newest) : pointed;
};
