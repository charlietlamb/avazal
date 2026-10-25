import { describe, expect, test } from "bun:test";
import {
  bindingsByGroup,
  type FocusTarget,
  isOnControl,
  isTypingIn,
  type KeyContext,
  type KeyInput,
  keyGlyphs,
  keySpeech,
  menuCommands,
  resolveKey,
  runsIn,
  shellCommandFor,
} from "@/mail/keymap";

const LIST: KeyContext = {
  composing: false,
  draftOpen: false,
  gapPending: false,
  helpOpen: false,
  menuOpen: false,
  onControl: false,
  scheduledOpen: false,
  sendable: false,
  threadOpen: false,
  typing: false,
  undoable: false,
};
const THREAD: KeyContext = { ...LIST, threadOpen: true };
const DRAFT: KeyContext = { ...THREAD, sendable: true };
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
    ["Meta+k", LIST, "menu.toggle"],
    ["Shift+?", LIST, "help.toggle"],
    ["Meta+,", LIST, "settings.open"],
    ["Meta+\\", THREAD, "pane.toggle"],
    ["j", THREAD, "thread.next"],
    ["h", THREAD, "tab.prev"],
    ["l", THREAD, "tab.next"],
    ["l", LIST, "tab.next"],
    ["Escape", THREAD, "thread.close"],
    ["r", THREAD, "draft.focus"],
    ["e", THREAD, "thread.done"],
    ["e", LIST, "thread.done"],
    ["Shift+U", LIST, "thread.unread"],
    ["Shift+U", THREAD, "thread.unread"],
    ["Shift+I", LIST, "thread.read"],
    ["Shift+I", THREAD, "thread.read"],
    ["Meta+Enter", DRAFT, "draft.send"],
    ["c", LIST, "compose.open"],
    ["Escape", COMPOSE, "compose.close"],
    ["Meta+Enter", { ...COMPOSE, sendable: true }, "draft.send"],
    ["Escape", MENU, "menu.close"],
    ["Meta+k", MENU, "menu.toggle"],
    ["Escape", { ...LIST, helpOpen: true }, "help.close"],
  ] as const)("%s resolves to its command", (shortcut, context, expected) => {
    expect(command(shortcut, context)).toBe(expected);
  });

  test("thread actions do nothing without an open thread", () => {
    expect(["r", "Escape"].map((key) => command(key, LIST))).toEqual([
      "none",
      "none",
    ]);
  });

  test("Enter and Space on a focused control keep their native action", () => {
    const control = { ...LIST, onControl: true };
    expect([
      command("Enter", control),
      command(" ", control),
      command("j", control),
      command("Meta+k", control),
      command("Meta+Enter", { ...DRAFT, onControl: true }),
    ]).toEqual(["none", "none", "thread.next", "menu.toggle", "draft.send"]);
  });

  test("Escape in the reply leaves the editor before it closes the thread", () => {
    expect([
      command("Escape", { ...THREAD, typing: true }),
      command("Escape", THREAD),
    ]).toEqual(["draft.leave", "thread.close"]);
  });

  test("ctrl counts as the mod key", () => {
    expect(command("Control+k", LIST)).toBe("menu.toggle");
  });

  test("send passes through when there is nothing to send", () => {
    expect([
      command("Meta+Enter", THREAD),
      command("Meta+Enter", DRAFT),
    ]).toEqual(["none", "draft.send"]);
  });

  test("plain letters are ignored while typing but mod combos still work", () => {
    const typing = { ...DRAFT, typing: true };
    expect([
      command("j", typing),
      command("r", typing),
      command("Meta+Enter", typing),
    ]).toEqual(["none", "none", "draft.send"]);
  });

  test("compose ignores list keys and letters typed into its fields", () => {
    expect([
      command("j", { ...COMPOSE, typing: false }),
      command("e", { ...COMPOSE, typing: false }),
      command("c", COMPOSE),
      command("c", { ...COMPOSE, typing: false }),
    ]).toEqual(["none", "none", "none", "compose.open"]);
  });

  test("the command menu swallows list navigation", () => {
    expect([
      command("j", { ...MENU, typing: false }),
      command("Meta+Enter", { ...MENU, sendable: true }),
    ]).toEqual(["none", "none"]);
  });

  test("read state keys need shift and stay out of compose, menus and fields", () => {
    expect([
      command("u", LIST),
      command("i", LIST),
      command("Shift+U", { ...COMPOSE, typing: false }),
      command("Shift+U", { ...MENU, typing: false }),
      command("Shift+I", { ...THREAD, typing: true }),
    ]).toEqual(["none", "none", "none", "none", "none"]);
  });

  test("z undoes a send only inside the undo window and never while typing", () => {
    const undoable = { ...THREAD, undoable: true };
    expect([
      command("z", undoable),
      command("z", { ...COMPOSE, undoable: true, typing: false }),
      command("z", { ...undoable, typing: true }),
      command("z", THREAD),
      command("Shift+Z", undoable),
      command("Meta+z", undoable),
      command("z", { ...undoable, menuOpen: true }),
    ]).toEqual([
      "send.undo",
      "send.undo",
      "none",
      "none",
      "none",
      "none",
      "none",
    ]);
  });

  test("the theme key is left to the app wide theme shortcut", () => {
    expect(command("t", LIST)).toBe("none");
  });
});

describe("draft and scheduled keys", () => {
  const REVIEW: KeyContext = { ...DRAFT, draftOpen: true };
  const IN_DRAFT: KeyContext = { ...REVIEW, typing: true };
  const SCHEDULED: KeyContext = { ...LIST, scheduledOpen: true };

  test("s schedules and mod+backspace discards a draft from outside it", () => {
    expect([
      command("s", REVIEW),
      command("Meta+Backspace", REVIEW),
      command("Control+Backspace", REVIEW),
    ]).toEqual(["draft.schedule", "draft.discard", "draft.discard"]);
  });

  test("mod+backspace inside the draft keeps deleting text, and s types an s", () => {
    expect([
      command("Meta+Backspace", IN_DRAFT),
      command("s", IN_DRAFT),
    ]).toEqual(["none", "none"]);
  });

  test("s and mod+backspace need a draft", () => {
    expect([command("s", THREAD), command("Meta+Backspace", THREAD)]).toEqual([
      "none",
      "none",
    ]);
  });

  test("Tab moves to the next gap only while gaps are left in the draft", () => {
    expect([
      command("Tab", { ...IN_DRAFT, gapPending: true }),
      command("Tab", IN_DRAFT),
      command("Tab", { ...REVIEW, gapPending: true }),
      command("Shift+Tab", { ...IN_DRAFT, gapPending: true }),
    ]).toEqual(["draft.nextGap", "none", "none", "none"]);
  });

  test("a scheduled send takes the same keys for send now, reschedule and cancel", () => {
    expect([
      command("Meta+Enter", SCHEDULED),
      command("s", SCHEDULED),
      command("Meta+Backspace", SCHEDULED),
      command("Escape", SCHEDULED),
      command("s", { ...SCHEDULED, typing: true }),
    ]).toEqual([
      "scheduled.sendNow",
      "scheduled.reschedule",
      "scheduled.cancel",
      "scheduled.close",
      "none",
    ]);
  });

  test("mod+enter still sends from inside a composer", () => {
    expect(command("Meta+Enter", IN_DRAFT)).toBe("draft.send");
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
    ["i", "go.inbox"],
    ["w", "go.waiting"],
    ["u", "go.updates"],
    ["o", "go.other"],
    ["d", "go.drafts"],
    ["s", "go.scheduled"],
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

describe("isOnControl", () => {
  const element = (ancestors: readonly string[]): FocusTarget => ({
    tagName: "A",
    isContentEditable: false,
    closest: (selector) =>
      ancestors.some((ancestor) => selector.includes(ancestor)) ? {} : null,
  });

  test("links and buttons are controls but thread rows are not", () => {
    expect([
      isOnControl(element(["a[href]"])),
      isOnControl(element(['[role="menuitem"]'])),
      isOnControl(element(["a[href]", "[data-thread]"])),
      isOnControl(element([])),
      isOnControl(null),
    ]).toEqual([true, true, false, false, false]);
  });
});

describe("keyGlyphs", () => {
  test("renders chords and sequences with the Apple command key", () => {
    expect(
      ["mod+k", "g w", "shift+?", "mod+enter", "escape", "shift+u"].map(
        (keys) => keyGlyphs(keys, "⌘")
      )
    ).toEqual([["⌘K"], ["G", "W"], ["?"], ["⌘↵"], ["Esc"], ["⇧U"]]);
  });

  test("renders Ctrl on other platforms", () => {
    expect(
      ["mod+k", "mod+enter", "mod+\\"].map((keys) => keyGlyphs(keys, "Ctrl"))
    ).toEqual([["Ctrl K"], ["Ctrl ↵"], ["Ctrl \\"]]);
  });
});

describe("keySpeech", () => {
  test("names every key for screen readers", () => {
    expect([
      keySpeech("mod+k", "⌘"),
      keySpeech("mod+enter", "Ctrl"),
      keySpeech("g w", "⌘"),
      keySpeech("shift+?", "⌘"),
      keySpeech("shift+i", "Ctrl"),
    ]).toEqual([
      "Command K",
      "Control Enter",
      "G then W",
      "Question mark",
      "Shift I",
    ]);
  });
});

describe("bindingsByGroup", () => {
  test("lists the read state shortcuts in the thread group of the shortcuts sheet", () => {
    expect(
      bindingsByGroup("Thread").map((binding) => [binding.label, binding.keys])
    ).toEqual([
      ["Mark done", "e"],
      ["Mark as read", "shift+i"],
      ["Mark as unread", "shift+u"],
      ["Reply or edit draft", "r"],
      ["Leave the reply", "escape"],
      ["Forward", "f"],
    ]);
  });

  test("reads the compose group in registry order", () => {
    expect(
      bindingsByGroup("Compose").map((binding) => [binding.label, binding.keys])
    ).toEqual([
      ["Close compose", "escape"],
      ["Compose", "c"],
      ["Send", "mod+enter"],
      ["Schedule", "s"],
      ["Discard draft", "mod+backspace"],
      ["Fill the next gap", "tab"],
      ["Send now", "mod+enter"],
      ["Reschedule", "s"],
      ["Cancel send", "mod+backspace"],
      ["Undo send", "z"],
    ]);
  });
});

describe("shell commands", () => {
  test("⌘B and Ctrl+B toggle the sidebar on every space", () => {
    expect(shellCommandFor(press("Meta+b"))).toBe("sidebar.toggle");
    expect(shellCommandFor(press("Control+b"))).toBe("sidebar.toggle");
    expect(shellCommandFor(press("Meta+B"))).toBe("sidebar.toggle");
    expect(shellCommandFor(press("b"))).toBeNull();
    expect(shellCommandFor(press("Meta+Shift+b"))).toBeNull();
    expect(shellCommandFor(press("Meta+k"))).toBeNull();
  });

  test("space keymaps leave ⌘B to the shell, even while typing", () => {
    expect(resolveKey(press("Meta+b"), LIST)).toEqual({ kind: "none" });
    expect(resolveKey(press("Meta+b"), COMPOSE)).toEqual({ kind: "none" });
    expect(resolveKey(press("Meta+k"), LIST)).toEqual({
      kind: "command",
      id: "menu.toggle",
    });
  });
});

describe("desktop", () => {
  test("claims browser-reserved chords only on desktop", () => {
    expect(resolveKey(press("Meta+w"), THREAD)).toEqual({ kind: "none" });
    expect(resolveKey(press("Meta+w"), THREAD, undefined, true)).toEqual({
      kind: "command",
      id: "thread.close",
    });
    expect(resolveKey(press("Meta+n"), LIST, undefined, true)).toEqual({
      kind: "command",
      id: "compose.open",
    });
  });

  test("keeps the original keys working on desktop", () => {
    expect(resolveKey(press("Escape"), THREAD, undefined, true)).toEqual({
      kind: "command",
      id: "thread.close",
    });
  });

  test("menu commands carry accelerators for chords and hints for sequences", () => {
    const byId = new Map(menuCommands().map((entry) => [entry.id, entry]));
    expect(byId.get("thread.close")?.accelerator).toBe("CmdOrCtrl+W");
    expect(byId.get("menu.toggle")?.accelerator).toBe("CmdOrCtrl+K");
    expect(byId.get("go.inbox")?.hint).toBe("G I");
    expect(byId.has("menu.close")).toBe(false);
  });

  test("the View menu offers Toggle sidebar on ⌘B", () => {
    const byId = new Map(menuCommands().map((entry) => [entry.id, entry]));
    expect(byId.get("sidebar.toggle")).toEqual({
      id: "sidebar.toggle",
      label: "Toggle sidebar",
      group: "App",
      accelerator: "CmdOrCtrl+B",
    });
  });

  test("menu clicks respect the same conditions as keys", () => {
    expect(runsIn("thread.done", LIST)).toBe(true);
    expect(runsIn("thread.done", MENU)).toBe(false);
    expect(runsIn("draft.send", LIST)).toBe(false);
  });
});
