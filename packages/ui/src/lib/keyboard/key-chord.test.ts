import { describe, expect, test } from "bun:test";
import {
  type FocusTarget,
  isTypingIn,
  type KeyEvent,
  keyListener,
  keyToken,
} from "@avazal/ui/lib/keyboard/key-chord";

interface FakeEvent extends KeyEvent {
  readonly log: string[];
}

const press = (key: string, modifiers: Partial<KeyEvent> = {}): FakeEvent => {
  const log: string[] = [];
  return {
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    defaultPrevented: false,
    target: null,
    ...modifiers,
    log,
    preventDefault: () => log.push("prevent"),
    stopPropagation: () => log.push("stop"),
  };
};

describe("keyToken", () => {
  test("names the chord with mod, alt and shift in a fixed order", () => {
    expect([
      keyToken(press("k", { metaKey: true })),
      keyToken(press("K", { ctrlKey: true, shiftKey: true })),
      keyToken(press("Enter", { metaKey: true })),
      keyToken(press("Escape")),
      keyToken(press(" ")),
      keyToken(press("ArrowDown", { altKey: true })),
      keyToken(press("?", { shiftKey: true })),
    ]).toEqual([
      "mod+k",
      "mod+shift+k",
      "mod+enter",
      "escape",
      "space",
      "alt+down",
      "shift+?",
    ]);
  });

  test("on a Mac Control stays its own key so it never stands in for Command", () => {
    expect([
      keyToken(press("k", { ctrlKey: true }), true),
      keyToken(press("k", { metaKey: true }), true),
      keyToken(press("Tab", { ctrlKey: true, shiftKey: true }), true),
    ]).toEqual(["ctrl+k", "mod+k", "ctrl+shift+tab"]);
  });

  test("Option chords and brackets read the physical key, not the typed symbol", () => {
    expect([
      keyToken({
        ...press("∑", { altKey: true, metaKey: true }),
        code: "KeyW",
      }),
      keyToken({ ...press("¡", { altKey: true }), code: "Digit1" }),
      keyToken({
        ...press("}", { metaKey: true, shiftKey: true }),
        code: "BracketRight",
      }),
    ]).toEqual(["mod+alt+w", "alt+1", "mod+shift+]"]);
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

describe("keyListener", () => {
  test("a chord map runs the matching entry and prevents the default", () => {
    const ran: string[] = [];
    const listen = keyListener<FakeEvent>({
      "mod+k": () => {
        ran.push("menu");
        return true;
      },
    });
    const hit = press("k", { metaKey: true });
    const miss = press("k");
    listen(hit);
    listen(miss);
    expect([ran, hit.log, miss.log]).toEqual([["menu"], ["prevent"], []]);
  });

  test("a handler that declines leaves the event alone", () => {
    const event = press("e");
    keyListener<FakeEvent>(() => false)(event);
    expect(event.log).toEqual([]);
  });

  test("ignored events never reach the handler", () => {
    const ran: string[] = [];
    const event = press("e", { defaultPrevented: true });
    keyListener<FakeEvent>(
      () => {
        ran.push("handled");
        return true;
      },
      { ignore: (pressed) => pressed.defaultPrevented }
    )(event);
    expect([ran, event.log]).toEqual([[], []]);
  });

  test("stop also stops propagation once handled", () => {
    const event = press("t");
    keyListener<FakeEvent>(() => true, { stop: true })(event);
    expect(event.log).toEqual(["prevent", "stop"]);
  });
});
