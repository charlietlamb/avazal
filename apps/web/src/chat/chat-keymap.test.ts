import { describe, expect, test } from "bun:test";
import { chatCommand } from "@/chat/chat-keymap";

const press = (
  key: string,
  modifiers: Partial<Record<"altKey" | "ctrlKey" | "metaKey", boolean>> = {}
) => ({
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  key,
  ...modifiers,
});

describe("chatCommand", () => {
  test("maps the chat keys, case-insensitively", () => {
    expect(
      ["e", "R", "t", "Escape", "j"].map((key) => chatCommand(press(key)))
    ).toEqual(["react", "thread", "thread", "escape", null]);
  });

  test("leaves modified keys to the app (⌘T, Ctrl+R)", () => {
    expect(chatCommand(press("t", { metaKey: true }))).toBe(null);
    expect(chatCommand(press("r", { ctrlKey: true }))).toBe(null);
  });
});
