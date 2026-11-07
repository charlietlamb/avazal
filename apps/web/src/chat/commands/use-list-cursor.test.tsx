import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { useListCursor } from "@/chat/commands/use-list-cursor";

type Cursor = ReturnType<typeof useListCursor>;

test("arrow keys move the cursor within the list and a new query resets it", async () => {
  const window = new Window();
  const globals = ["window", "document", "IS_REACT_ACT_ENVIRONMENT"] as const;
  const previous = globals.map((name) =>
    Object.getOwnPropertyDescriptor(globalThis, name)
  );
  const install = [window, window.document, true];
  for (const [index, name] of globals.entries()) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: install[index],
    });
  }
  const seen: { cursor: Cursor | null } = { cursor: null };
  function Probe() {
    seen.cursor = useListCursor();
    return null;
  }
  const cursor = () => {
    if (seen.cursor === null) {
      throw new Error("not rendered");
    }
    return seen.cursor;
  };
  const press = (key: string, count: number) => {
    let handled = false;
    act(() => {
      handled = cursor().onKey(key, count);
    });
    return handled;
  };
  const root = createRoot(window.document.createElement("div") as never);
  try {
    await act(() => root.render(<Probe />));
    expect(press("ArrowUp", 3)).toBe(true);
    expect(cursor().active).toBe(0);
    press("ArrowDown", 3);
    press("ArrowDown", 3);
    press("ArrowDown", 3);
    expect(cursor().active).toBe(2);
    press("ArrowDown", 2);
    expect(cursor().active).toBe(1);
    expect(press("Enter", 3)).toBe(false);
    expect(cursor().active).toBe(1);
    act(() => cursor().setQuery("ma"));
    expect(cursor()).toMatchObject({ active: 0, query: "ma" });
    press("ArrowDown", 0);
    expect(cursor().active).toBe(0);
  } finally {
    await act(() => root.unmount());
    for (const [index, name] of globals.entries()) {
      const descriptor = previous[index];
      if (descriptor === undefined) {
        Reflect.deleteProperty(globalThis, name);
      } else {
        Object.defineProperty(globalThis, name, descriptor);
      }
    }
    await window.happyDOM.abort();
  }
});
