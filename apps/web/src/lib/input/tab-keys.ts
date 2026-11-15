import type { KeyInput } from "@avazal/ui/lib/keyboard/key-chord";
import type { ShortcutId } from "@/keyboard/shortcuts";

export type TabKeyAction =
  | { readonly kind: "new" }
  | { readonly kind: "close" }
  | { readonly kind: "closeOthers" }
  | { readonly kind: "reopen" }
  | { readonly kind: "select"; readonly index: number | "last" }
  | { readonly kind: "step"; readonly by: 1 | -1 }
  | { readonly kind: "history"; readonly by: 1 | -1 };

export const TAB_COMMANDS = {
  "tabs.new": { kind: "new" },
  "tabs.close": { kind: "close" },
  "tabs.reopen": { kind: "reopen" },
  "tabs.closeOthers": { kind: "closeOthers" },
  "tabs.next": { kind: "step", by: 1 },
  "tabs.prev": { kind: "step", by: -1 },
  "history.back": { kind: "history", by: -1 },
  "history.forward": { kind: "history", by: 1 },
} as const satisfies Partial<Record<ShortcutId, TabKeyAction>>;

export type TabCommandId = keyof typeof TAB_COMMANDS;

const LAST_TAB_DIGIT = 9;

export const tabSelectOf = (input: KeyInput): TabKeyAction | null => {
  if (!input.ctrlKey || input.metaKey || input.altKey || input.shiftKey) {
    return null;
  }
  const digit = Number.parseInt(input.key, 10);
  if (Number.isNaN(digit) || digit < 1) {
    return null;
  }
  return digit === LAST_TAB_DIGIT
    ? { kind: "select", index: "last" }
    : { kind: "select", index: digit - 1 };
};

export const runsOnWeb = (action: TabKeyAction) =>
  action.kind === "closeOthers";

export const stepIndex = (current: number, by: 1 | -1, count: number) =>
  (current + by + count) % count;
