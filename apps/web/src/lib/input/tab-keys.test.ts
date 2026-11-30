import { describe, expect, test } from "bun:test";
import { type KeyInput, keyToken } from "@avazal/ui/lib/keyboard/key-chord";
import { defaultKeysOf, matchKeys } from "@/keyboard/keybindings";
import {
  stepIndex,
  TAB_COMMANDS,
  type TabCommandId,
  tabDigitOf,
  tabSelectOf,
} from "@/lib/input/tab-keys";

const press = (key: string, modifiers: Partial<KeyInput> = {}): KeyInput => ({
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  key,
  ...modifiers,
});

const IDS = Object.keys(TAB_COMMANDS) as TabCommandId[];

const tabCommand = (input: KeyInput) => {
  const match = matchKeys(keyToken(input, true), IDS, defaultKeysOf);
  return match.kind === "command" ? match.id : null;
};

describe("tab commands", () => {
  test("command T opens, command W closes and command shift T reopens", () => {
    expect([
      tabCommand(press("t", { metaKey: true })),
      tabCommand(press("w", { metaKey: true })),
      tabCommand(press("T", { metaKey: true, shiftKey: true })),
    ]).toEqual(["tabs.new", "tabs.close", "tabs.reopen"]);
  });

  test("option command W closes the other tabs whatever the layout types", () => {
    expect(
      tabCommand({
        ...press("∑", { altKey: true, metaKey: true }),
        code: "KeyW",
      })
    ).toBe("tabs.closeOthers");
  });

  test("control tab and command shift brackets step through tabs", () => {
    expect([
      tabCommand(press("Tab", { ctrlKey: true })),
      tabCommand(press("Tab", { ctrlKey: true, shiftKey: true })),
      tabCommand({
        ...press("}", { metaKey: true, shiftKey: true }),
        code: "BracketRight",
      }),
      tabCommand({
        ...press("{", { metaKey: true, shiftKey: true }),
        code: "BracketLeft",
      }),
    ]).toEqual(["tabs.next", "tabs.prev", "tabs.next", "tabs.prev"]);
  });

  test("command brackets go back and forward", () => {
    expect([
      tabCommand(press("[", { metaKey: true })),
      tabCommand(press("]", { metaKey: true })),
    ]).toEqual(["history.back", "history.forward"]);
  });

  test("plain keys and control letters on a Mac are not tab commands", () => {
    expect([
      tabCommand(press("t")),
      tabCommand(press("w", { ctrlKey: true })),
      tabCommand(press("k", { metaKey: true })),
    ]).toEqual([null, null, null]);
  });
});

describe("tabSelectOf", () => {
  test("command 1 to 8 select by position and 9 selects the last tab", () => {
    expect([
      tabSelectOf(press("1", { metaKey: true }), true),
      tabSelectOf(press("8", { metaKey: true }), true),
      tabSelectOf(press("9", { metaKey: true }), true),
      tabSelectOf(press("2", { ctrlKey: true }), false),
    ]).toEqual([
      { kind: "select", index: 0 },
      { kind: "select", index: 7 },
      { kind: "select", index: "last" },
      { kind: "select", index: 1 },
    ]);
  });

  test("ignores control on a Mac, extra modifiers and zero", () => {
    expect([
      tabSelectOf(press("1", { ctrlKey: true }), true),
      tabSelectOf(press("!", { metaKey: true, shiftKey: true }), true),
      tabSelectOf(press("0", { metaKey: true }), true),
    ]).toEqual([null, null, null]);
  });
});

describe("tabDigitOf", () => {
  test("numbers the first eight tabs and gives 9 to the last", () => {
    expect(
      Array.from({ length: 11 }, (_, index) => tabDigitOf(index, 11))
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, null, null, 9]);
    expect([tabDigitOf(2, 3), tabDigitOf(8, 9)]).toEqual([3, 9]);
  });
});

describe("stepIndex", () => {
  test("wraps around both ends", () => {
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(0, -1, 3)).toBe(2);
  });
});
