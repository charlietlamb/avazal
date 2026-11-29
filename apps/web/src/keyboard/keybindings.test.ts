import { describe, expect, test } from "bun:test";
import { FEATURES_OFF } from "@avazal/schema/workspace-features";
import { spaceOrderOf } from "@/components/shell/rail/rail-spaces";
import {
  activeKeysOf,
  configuredKeysOf,
  conflictOf,
  DEFAULT_KEYBOARD,
  isSingleKey,
  isSpaceKey,
  keysAfter,
  matchKeys,
  reachesWhileTyping,
  reservedReason,
  withKeys,
  withoutConflict,
} from "@/keyboard/keybindings";
import { SHORTCUT_IDS, shortcutOf } from "@/keyboard/shortcuts";
import { featureSwitches } from "@/workspace-features/use-workspace-features";

describe("defaults", () => {
  test("no two commands that work in the same place share a key", () => {
    const clashes = SHORTCUT_IDS.filter(
      (id) =>
        shortcutOf(id).hidden === undefined &&
        configuredKeysOf(id, {}).some(
          (keys) => conflictOf(id, keys, {}) !== null
        )
    );
    expect(clashes).toEqual([]);
  });

  test("Chat's T opens a thread because the theme toggle takes Shift T", () => {
    expect(configuredKeysOf("chat.thread", {})).toEqual(["t"]);
    expect(configuredKeysOf("theme.toggle", {})).toEqual(["shift+t"]);
  });
});

describe("activeKeysOf", () => {
  test("browser-owned chords only work in the desktop app", () => {
    expect(activeKeysOf("compose.open", DEFAULT_KEYBOARD, false)).toEqual([
      "c",
    ]);
    expect(activeKeysOf("compose.open", DEFAULT_KEYBOARD, true)).toEqual([
      "c",
      "mod+n",
    ]);
  });

  test("turning single keys off drops letters and G sequences but keeps chords", () => {
    const off = { ...DEFAULT_KEYBOARD, singleKeys: false };
    expect([
      activeKeysOf("thread.done", off, true),
      activeKeysOf("go.chat", off, true),
      activeKeysOf("go.chat", off, false),
      activeKeysOf("menu.toggle", off, false),
    ]).toEqual([[], ["mod+1"], [], ["mod+k"]]);
  });

  test("only command 1 to 9 count as space keys", () => {
    expect(
      ["mod+1", "mod+9", "mod+0", "mod+shift+1", "1", "g 1"].map(isSpaceKey)
    ).toEqual([true, true, false, false, false, false]);
  });

  test("space numbers follow the apps shown in the rail", () => {
    const spaces = spaceOrderOf(
      featureSwitches({ ...FEATURES_OFF, gmail: false, calendar: false })
    );
    const keyboard = { ...DEFAULT_KEYBOARD, spaces };
    expect([
      activeKeysOf("go.files", keyboard, true),
      activeKeysOf("go.agents", keyboard, true),
      activeKeysOf("go.mail", keyboard, true),
    ]).toEqual([["g f", "mod+3"], ["g a", "mod+4"], ["g m"]]);
    expect(activeKeysOf("go.files", DEFAULT_KEYBOARD, true)).toEqual([
      "g f",
      "mod+5",
    ]);
  });

  test("context keys follow the command they mirror", () => {
    const overrides = withKeys({}, "draft.schedule", ["l"]);
    expect(configuredKeysOf("scheduled.reschedule", overrides)).toEqual(["l"]);
  });
});

describe("editing keys", () => {
  test("a key matching the defaults stores nothing", () => {
    expect(withKeys({ "thread.done": ["x"] }, "thread.done", ["e"])).toEqual(
      {}
    );
  });

  test("an empty list turns the command off", () => {
    const overrides = withKeys({}, "thread.done", []);
    expect(
      activeKeysOf("thread.done", { ...DEFAULT_KEYBOARD, overrides }, true)
    ).toEqual([]);
  });

  test("recording adds, replaces in place and never duplicates", () => {
    expect([
      keysAfter(["e"], "x", null),
      keysAfter(["e", "y"], "x", "e"),
      keysAfter(["e", "x"], "x", "e"),
      keysAfter(["e"], "e", "e"),
    ]).toEqual([["e", "x"], ["x", "y"], ["x"], ["e"]]);
  });
});

describe("conflictOf", () => {
  test("the same key in two spaces is not a conflict", () => {
    expect(conflictOf("chat.react", "e", {})).toBeNull();
  });

  test("a General key clashes everywhere and a sequence clashes with its prefix", () => {
    expect([
      conflictOf("thread.done", "mod+k", {}),
      conflictOf("thread.done", "g", {}),
      conflictOf("thread.done", "g i", {}),
    ]).toEqual(["menu.toggle", "go.chat", "go.inbox"]);
  });

  test("replacing leaves the other command its remaining keys", () => {
    const overrides = withoutConflict({}, "chat.react", "r");
    expect(configuredKeysOf("chat.react", overrides)).toEqual(["e"]);
  });
});

describe("reservedReason", () => {
  test("refuses system chords and bare focus keys but allows them in chords", () => {
    expect(
      ["mod+q", "tab", "escape", "mod+enter", "g d"].map(
        (keys) => reservedReason(keys) ?? "allowed"
      )
    ).toEqual([
      "quits the app",
      "moves focus",
      "closes and cancels",
      "allowed",
      "allowed",
    ]);
  });
});

describe("key kinds", () => {
  test("single keys are bare letters, digits and symbols, in or out of a sequence", () => {
    expect(
      ["e", "shift+?", "g i", "mod+k", "escape", "f6", "alt+1"].map(isSingleKey)
    ).toEqual([true, true, true, false, false, false, false]);
  });

  test("only chords with Command, Option or Control, Escape and Tab reach a field", () => {
    expect(
      ["mod+enter", "alt+w", "ctrl+tab", "escape", "tab", "e", "shift+e"].map(
        reachesWhileTyping
      )
    ).toEqual([true, true, true, true, true, false, false]);
  });
});

describe("matchKeys", () => {
  const keysFor = (id: string) =>
    ({ inbox: ["g i"], done: ["e"], menu: ["mod+k"] })[id] ?? [];
  const ids = ["inbox", "done", "menu"];

  test("waits on a sequence prefix and resolves its second key", () => {
    expect([
      matchKeys("g", ids, keysFor),
      matchKeys("g i", ids, keysFor),
      matchKeys("g x", ids, keysFor),
      matchKeys("e", ids, keysFor),
    ]).toEqual([
      { kind: "pending", prefix: "g" },
      { kind: "command", id: "inbox" },
      { kind: "none" },
      { kind: "command", id: "done" },
    ]);
  });
});
