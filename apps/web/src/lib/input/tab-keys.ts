import type { KeyInput } from "@avazal/ui/lib/keyboard/key-chord";
import {
  RAIL_SPACES,
  type RailPath,
} from "@/components/shell/rail/rail-spaces";

export type TabKeyAction =
  | { readonly kind: "new" }
  | { readonly kind: "close" }
  | { readonly kind: "closeOthers" }
  | { readonly kind: "reopen" }
  | { readonly kind: "select"; readonly index: number | "last" }
  | { readonly kind: "space"; readonly to: RailPath }
  | { readonly kind: "step"; readonly by: 1 | -1 }
  | { readonly kind: "history"; readonly by: 1 | -1 };

export interface TabKeyInput extends KeyInput {
  readonly code?: string;
}

const LAST_TAB_DIGIT = "9";

const commandKey = (input: KeyInput) =>
  input.metaKey && !input.ctrlKey && !input.altKey;

const controlKey = (input: KeyInput) =>
  input.ctrlKey && !input.metaKey && !input.altKey && !input.shiftKey;

const digitOf = (key: string) => {
  const digit = Number.parseInt(key, 10);
  return Number.isNaN(digit) ? null : digit;
};

const selectOf = (input: KeyInput): TabKeyAction | null => {
  const digit = controlKey(input) ? digitOf(input.key) : null;
  if (digit === null || digit < 1) {
    return null;
  }
  return digit === Number(LAST_TAB_DIGIT)
    ? { kind: "select", index: "last" }
    : { kind: "select", index: digit - 1 };
};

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

const isCloseOthers = (input: TabKeyInput) =>
  input.metaKey &&
  input.altKey &&
  !input.ctrlKey &&
  !input.shiftKey &&
  (input.code === "KeyW" || input.key.toLowerCase() === "w");

export const resolveTabKey = (input: TabKeyInput): TabKeyAction | null => {
  if (isCloseOthers(input)) {
    return { kind: "closeOthers" };
  }
  const step = stepOf(input) ?? selectOf(input);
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
  const digit = digitOf(key);
  const space = digit === null ? undefined : RAIL_SPACES[digit - 1];
  return space === undefined ? null : { kind: "space", to: space.to };
};

export const runsOnWeb = (action: TabKeyAction) =>
  action.kind === "closeOthers";

export const stepIndex = (current: number, by: 1 | -1, count: number) =>
  (current + by + count) % count;
