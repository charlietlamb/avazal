import type { KeyInput } from "@/mail/keymap";

export type TabKeyAction =
  | { readonly kind: "new" }
  | { readonly kind: "close" }
  | { readonly kind: "reopen" }
  | { readonly kind: "select"; readonly index: number | "last" }
  | { readonly kind: "step"; readonly by: 1 | -1 }
  | { readonly kind: "history"; readonly by: 1 | -1 };

const LAST_TAB_DIGIT = "9";

const commandKey = (input: KeyInput) =>
  input.metaKey && !input.ctrlKey && !input.altKey;

const stepOf = (input: KeyInput): TabKeyAction | null => {
  if (input.ctrlKey && !input.metaKey && input.key === "Tab") {
    return { kind: "step", by: input.shiftKey ? -1 : 1 };
  }
  if (commandKey(input) && input.shiftKey) {
    if (input.key === "]" || input.key === "}") {
      return { kind: "step", by: 1 };
    }
    if (input.key === "[" || input.key === "{") {
      return { kind: "step", by: -1 };
    }
  }
  return null;
};

export const resolveTabKey = (input: KeyInput): TabKeyAction | null => {
  const step = stepOf(input);
  if (step !== null) {
    return step;
  }
  if (!commandKey(input)) {
    return null;
  }
  const key = input.key.toLowerCase();
  if (input.shiftKey) {
    return key === "t" ? { kind: "reopen" } : null;
  }
  if (key === "t") {
    return { kind: "new" };
  }
  if (key === "w") {
    return { kind: "close" };
  }
  if (key === "[") {
    return { kind: "history", by: -1 };
  }
  if (key === "]") {
    return { kind: "history", by: 1 };
  }
  if (key === LAST_TAB_DIGIT) {
    return { kind: "select", index: "last" };
  }
  const digit = Number.parseInt(key, 10);
  return digit >= 1 && digit <= 8 ? { kind: "select", index: digit - 1 } : null;
};

export const stepIndex = (current: number, by: 1 | -1, count: number) =>
  (current + by + count) % count;
