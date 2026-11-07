import { describe, expect, test } from "bun:test";
import {
  type AttentionScope,
  isAttended,
  isVisible,
  subscribeAttention,
} from "@/lib/desktop/window-attention";

class FakeDocument extends EventTarget {
  focused = true;
  visibilityState: DocumentVisibilityState = "visible";
  hasFocus = () => this.focused;
}

const scopeOf = () => {
  const document = new FakeDocument();
  const window = new EventTarget();
  const scope: AttentionScope = { document, window };
  return { document, scope, window };
};

describe("window attention", () => {
  test("is attended only while visible and focused", () => {
    const { document, scope } = scopeOf();
    expect(isAttended(scope)).toBe(true);
    document.focused = false;
    expect(isAttended(scope)).toBe(false);
    expect(isVisible(scope)).toBe(true);
    document.focused = true;
    document.visibilityState = "hidden";
    expect(isAttended(scope)).toBe(false);
    expect(isVisible(scope)).toBe(false);
  });

  test("a hidden window that still reports focus is never attended", () => {
    const { document, scope } = scopeOf();
    document.visibilityState = "hidden";
    expect(isAttended(scope)).toBe(false);
  });

  test("tells subscribers about focus, blur and visibility until unsubscribed", () => {
    const { document, scope, window } = scopeOf();
    const seen: boolean[] = [];
    const stop = subscribeAttention(scope, () => seen.push(isAttended(scope)));
    document.focused = false;
    window.dispatchEvent(new Event("blur"));
    document.focused = true;
    window.dispatchEvent(new Event("focus"));
    document.visibilityState = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    stop();
    document.visibilityState = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    expect(seen).toEqual([false, true, false]);
  });
});
