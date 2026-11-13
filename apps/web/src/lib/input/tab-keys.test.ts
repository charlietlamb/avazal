import { describe, expect, test } from "bun:test";
import type { KeyInput } from "@avazal/ui/lib/keyboard/key-chord";
import { resolveTabKey, stepIndex } from "@/lib/input/tab-keys";

const press = (key: string, modifiers: Partial<KeyInput> = {}): KeyInput => ({
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  key,
  ...modifiers,
});

describe("resolveTabKey", () => {
  test("command T opens and command W closes a tab", () => {
    expect(resolveTabKey(press("t", { metaKey: true }))).toEqual({
      kind: "new",
    });
    expect(resolveTabKey(press("w", { metaKey: true }))).toEqual({
      kind: "close",
    });
  });

  test("option command W closes the other tabs", () => {
    expect(
      resolveTabKey({
        ...press("∑", { altKey: true, metaKey: true }),
        code: "KeyW",
      })
    ).toEqual({ kind: "closeOthers" });
    expect(resolveTabKey(press("w", { altKey: true, metaKey: true }))).toEqual({
      kind: "closeOthers",
    });
    expect(
      resolveTabKey(press("w", { altKey: true, ctrlKey: true }))
    ).toBeNull();
  });

  test("command shift T reopens the last closed tab", () => {
    expect(
      resolveTabKey(press("T", { metaKey: true, shiftKey: true }))
    ).toEqual({ kind: "reopen" });
  });

  test("control 1 to 8 select by position and 9 selects the last tab", () => {
    expect(resolveTabKey(press("1", { ctrlKey: true }))).toEqual({
      kind: "select",
      index: 0,
    });
    expect(resolveTabKey(press("8", { ctrlKey: true }))).toEqual({
      kind: "select",
      index: 7,
    });
    expect(resolveTabKey(press("9", { ctrlKey: true }))).toEqual({
      kind: "select",
      index: "last",
    });
  });

  test("command 1 to 5 switch between the rail spaces in order", () => {
    expect(resolveTabKey(press("1", { metaKey: true }))).toEqual({
      kind: "space",
      to: "/chat",
    });
    expect(resolveTabKey(press("2", { metaKey: true }))).toEqual({
      kind: "space",
      to: "/calendar",
    });
    expect(resolveTabKey(press("3", { metaKey: true }))).toEqual({
      kind: "space",
      to: "/",
    });
    expect(resolveTabKey(press("4", { metaKey: true }))).toEqual({
      kind: "space",
      to: "/files",
    });
    expect(resolveTabKey(press("5", { metaKey: true }))).toEqual({
      kind: "space",
      to: "/agents",
    });
    expect(resolveTabKey(press("6", { metaKey: true }))).toBeNull();
  });

  test("control tab and command shift brackets step through tabs", () => {
    expect(resolveTabKey(press("Tab", { ctrlKey: true }))).toEqual({
      kind: "step",
      by: 1,
    });
    expect(
      resolveTabKey(press("Tab", { ctrlKey: true, shiftKey: true }))
    ).toEqual({ kind: "step", by: -1 });
    expect(
      resolveTabKey(press("}", { metaKey: true, shiftKey: true }))
    ).toEqual({ kind: "step", by: 1 });
    expect(
      resolveTabKey(press("{", { metaKey: true, shiftKey: true }))
    ).toEqual({ kind: "step", by: -1 });
  });

  test("command brackets go back and forward", () => {
    expect(resolveTabKey(press("[", { metaKey: true }))).toEqual({
      kind: "history",
      by: -1,
    });
    expect(resolveTabKey(press("]", { metaKey: true }))).toEqual({
      kind: "history",
      by: 1,
    });
  });

  test("plain keys and other chords are ignored", () => {
    expect(resolveTabKey(press("t"))).toBeNull();
    expect(resolveTabKey(press("0", { metaKey: true }))).toBeNull();
    expect(resolveTabKey(press("w", { ctrlKey: true }))).toBeNull();
    expect(
      resolveTabKey(press("1", { ctrlKey: true, shiftKey: true }))
    ).toBeNull();
    expect(resolveTabKey(press("k", { metaKey: true }))).toBeNull();
  });
});

describe("stepIndex", () => {
  test("wraps around both ends", () => {
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(0, -1, 3)).toBe(2);
  });
});
