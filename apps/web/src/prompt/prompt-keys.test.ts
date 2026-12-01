import { describe, expect, test } from "bun:test";
import {
  type PromptKey,
  type PromptKeyContext,
  promptKey,
} from "@/prompt/prompt-keys";

const key = (name: string, extra: Partial<PromptKey> = {}): PromptKey => ({
  altKey: false,
  code: name,
  ctrlKey: false,
  isComposing: false,
  key: name,
  metaKey: false,
  shiftKey: false,
  ...extra,
});

const TYPING: PromptKeyContext = {
  blank: false,
  mac: true,
  open: false,
  suggesting: false,
};

const SUGGESTING: PromptKeyContext = {
  ...TYPING,
  open: true,
  suggesting: true,
};

describe("prompt keys", () => {
  test("arrows move through open suggestions", () => {
    expect(promptKey(key("ArrowDown"), SUGGESTING)).toEqual({
      kind: "move",
      by: 1,
    });
    expect(promptKey(key("ArrowUp"), SUGGESTING)).toEqual({
      kind: "move",
      by: -1,
    });
  });

  test("Enter and Tab pick the highlighted suggestion", () => {
    expect(promptKey(key("Enter"), SUGGESTING)).toEqual({ kind: "choose" });
    expect(promptKey(key("Tab"), SUGGESTING)).toEqual({ kind: "choose" });
  });

  test("Escape closes the menu", () => {
    expect(promptKey(key("Escape"), SUGGESTING)).toEqual({ kind: "escape" });
  });

  test("Enter submits and Shift+Enter breaks the line when nothing is suggested", () => {
    expect(promptKey(key("Enter"), TYPING)).toEqual({ kind: "send" });
    expect(promptKey(key("Enter", { shiftKey: true }), TYPING)).toEqual({
      kind: "newline",
    });
  });

  test("arrows move the caret when nothing is suggested", () => {
    expect(promptKey(key("ArrowDown"), TYPING)).toBeNull();
  });

  test("keys during IME composition are left to the input method", () => {
    expect(
      promptKey(key("Enter", { isComposing: true }), SUGGESTING)
    ).toBeNull();
    expect(promptKey(key("Enter", { isComposing: true }), TYPING)).toBeNull();
  });

  test("rich-text shortcuts don't apply to a plain prompt", () => {
    expect(promptKey(key("b", { metaKey: true }), TYPING)).toBeNull();
  });
});
