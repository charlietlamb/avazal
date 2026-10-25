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
