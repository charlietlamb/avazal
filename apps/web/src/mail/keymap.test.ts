import { describe, expect, test } from "bun:test";
import {
  type FocusTarget,
  isTypingIn,
  type KeyContext,
  type KeyInput,
  keyGlyphs,
  resolveKey,
} from "@/mail/keymap";

const LIST: KeyContext = {
  composing: false,
  draftStale: false,
  helpOpen: false,
  menuOpen: false,
  threadOpen: false,
  typing: false,
};
const THREAD: KeyContext = { ...LIST, threadOpen: true };
const COMPOSE: KeyContext = { ...LIST, composing: true, typing: true };
const MENU: KeyContext = { ...LIST, menuOpen: true, typing: true };

const press = (shortcut: string): KeyInput => {
  const parts = shortcut.split("+");
  return {
    key: parts.at(-1) ?? "",
    metaKey: parts.includes("Meta"),
    ctrlKey: parts.includes("Control"),
    shiftKey: parts.includes("Shift"),
    altKey: parts.includes("Alt"),
  };
};

const command = (shortcut: string, context: KeyContext, pending?: string) => {
  const resolution = resolveKey(press(shortcut), context, pending);
  return resolution.kind === "command" ? resolution.id : resolution.kind;
};

describe("resolveKey", () => {
  test.each([
    ["j", LIST, "thread.next"],
    ["k", LIST, "thread.prev"],
    ["Enter", LIST, "thread.open"],
    ["c", LIST, "compose.open"],
    ["t", LIST, "theme.toggle"],
    ["Meta+k", LIST, "menu.toggle"],
    ["Shift+?", LIST, "help.toggle"],
    ["Meta+,", LIST, "settings.open"],
    ["Meta+b", LIST, "sidebar.toggle"],
    ["Meta+\\", THREAD, "list.toggle"],
    ["j", THREAD, "thread.next"],
    ["Escape", THREAD, "thread.close"],
    ["e", THREAD, "thread.done"],
    ["h", THREAD, "thread.remind"],
    ["r", THREAD, "draft.focus"],
    [";", THREAD, "thread.expand"],
    ["Meta+Enter", THREAD, "draft.send"],
    ["Meta+j", THREAD, "draft.rewrite"],
    ["Escape", COMPOSE, "compose.close"],
    ["Meta+Enter", COMPOSE, "draft.send"],
    ["Meta+j", COMPOSE, "draft.rewrite"],
    ["Escape", MENU, "menu.close"],
    ["Meta+k", MENU, "menu.toggle"],
    ["Escape", { ...LIST, helpOpen: true }, "help.close"],
  ] as const)("%s resolves to its command", (shortcut, context, expected) => {
    expect(command(shortcut, context)).toBe(expected);
  });

  test("thread actions do nothing without an open thread", () => {
    expect(
      ["e", "h", "r", ";", "Escape"].map((key) => command(key, LIST))
    ).toEqual(["none", "none", "none", "none", "none"]);
  });

  test("ctrl counts as the mod key", () => {
    expect(command("Control+k", LIST)).toBe("menu.toggle");
  });

  test("a stale draft cannot be sent from the keyboard", () => {
    expect(command("Meta+Enter", { ...THREAD, draftStale: true })).toBe("none");
  });

  test("plain letters are ignored while typing but mod combos still work", () => {
    const typing = { ...THREAD, typing: true };
    expect([
      command("j", typing),
      command("e", typing),
      command("Meta+Enter", typing),
    ]).toEqual(["none", "none", "draft.send"]);
  });

  test("the command menu swallows list navigation", () => {
    expect([
      command("j", { ...MENU, typing: false }),
      command("c", MENU),
    ]).toEqual(["none", "none"]);
  });
});

describe("go-to sequences", () => {
  test("g waits for the next key", () => {
    expect(resolveKey(press("g"), LIST)).toEqual({
      kind: "pending",
      prefix: "g",
    });
  });

  test.each([
    ["w", "go.waiting"],
    ["u", "go.updates"],
    ["i", "go.inbox"],
  ] as const)("g then %s resolves to %s", (key, expected) => {
    expect(command(key, LIST, "g")).toBe(expected);
  });

  test("g then an unbound key clears the prefix", () => {
    expect(resolveKey(press("x"), LIST, "g")).toEqual({ kind: "none" });
  });

  test("w without a prefix does nothing", () => {
    expect(command("w", LIST)).toBe("none");
  });

  test("g is ignored while typing", () => {
    expect(command("g", { ...LIST, typing: true })).toBe("none");
  });
});

describe("isTypingIn", () => {
  const element = (
    tagName: string,
    ancestors: readonly string[] = []
  ): FocusTarget => ({
    tagName,
    isContentEditable: false,
    closest: (selector) => (ancestors.includes(selector) ? {} : null),
  });

  test("text fields and editable content count as typing", () => {
    expect([
      isTypingIn(element("INPUT")),
      isTypingIn(element("TEXTAREA")),
      isTypingIn({ ...element("DIV"), isContentEditable: true }),
      isTypingIn(element("BUTTON")),
      isTypingIn(null),
    ]).toEqual([true, true, true, false, false]);
  });

  test("an input left focused inside a closing dialog does not swallow keys", () => {
    expect(isTypingIn(element("INPUT", ['[role="dialog"][data-closed]']))).toBe(
      false
    );
  });
});

describe("keyGlyphs", () => {
  test("renders chords and sequences for display", () => {
    expect([
      keyGlyphs("mod+k"),
      keyGlyphs("g w"),
      keyGlyphs("shift+?"),
      keyGlyphs("mod+enter"),
      keyGlyphs("escape"),
    ]).toEqual([["⌘K"], ["G", "W"], ["?"], ["⌘↵"], ["esc"]]);
  });
});
