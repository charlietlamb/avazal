import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const window = new Window();
const globals = [
  "window",
  "document",
  "HTMLElement",
  "Element",
  "KeyboardEvent",
  "IS_REACT_ACT_ENVIRONMENT",
] as const;
const installed = [
  window,
  window.document,
  window.HTMLElement,
  window.Element,
  window.KeyboardEvent,
  true,
];
const previous = globals.map((name) =>
  Object.getOwnPropertyDescriptor(globalThis, name)
);

beforeAll(() => {
  for (const [index, name] of globals.entries()) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: installed[index],
    });
  }
});

afterAll(async () => {
  for (const [index, name] of globals.entries()) {
    const descriptor = previous[index];
    if (descriptor === undefined) {
      Reflect.deleteProperty(globalThis, name);
    } else {
      Object.defineProperty(globalThis, name, descriptor);
    }
  }
  await window.happyDOM.abort();
});

interface Modifiers {
  readonly altKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly shiftKey?: boolean;
}

function Shortcut({
  shortcut,
  meta,
  onTrigger,
}: {
  readonly meta: boolean;
  readonly onTrigger: () => void;
  readonly shortcut: string;
}) {
  useShortcut(shortcut, { meta, onTrigger });
  return null;
}

const firesOn = async (
  shortcut: string,
  meta: boolean,
  presses: readonly (readonly [string, Modifiers])[],
  target: () => EventTarget = () => window.document.body as never
) => {
  const fired: number[] = [];
  const root: Root = createRoot(window.document.createElement("div") as never);
  let index = 0;
  await act(() =>
    root.render(
      <Shortcut
        meta={meta}
        onTrigger={() => fired.push(index)}
        shortcut={shortcut}
      />
    )
  );
  for (const [key, modifiers] of presses) {
    target().dispatchEvent(
      new window.KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key,
        ...modifiers,
      }) as never
    );
    index += 1;
  }
  await act(() => root.unmount());
  return fired;
};

describe("useShortcut", () => {
  test("a plain key fires only without modifiers", async () => {
    expect(
      await firesOn("t", false, [
        ["t", {}],
        ["T", { shiftKey: true }],
        ["t", { altKey: true }],
        ["t", { metaKey: true }],
        ["t", { ctrlKey: true }],
        ["T", {}],
      ])
    ).toEqual([0, 5]);
  });

  test("a mod shortcut fires on ⌘ or Ctrl, never with Shift or Alt", async () => {
    expect(
      await firesOn("s", true, [
        ["s", { metaKey: true }],
        ["s", { ctrlKey: true }],
        ["S", { metaKey: true, shiftKey: true }],
        ["s", { metaKey: true, altKey: true }],
        ["s", {}],
      ])
    ).toEqual([0, 1]);
  });

  test("mod+enter ignores ⌘⇧↵ and ⌘⌥↵", async () => {
    expect(
      await firesOn("enter", true, [
        ["Enter", { metaKey: true }],
        ["Enter", { metaKey: true, shiftKey: true }],
        ["Enter", { metaKey: true, altKey: true }],
        ["Enter", {}],
      ])
    ).toEqual([0]);
  });

  test("a plain key waits while typing or inside a menu", async () => {
    const input = window.document.createElement("input");
    window.document.body.append(input);
    const menu = window.document.createElement("div");
    menu.setAttribute("role", "menu");
    const item = window.document.createElement("button");
    menu.append(item);
    window.document.body.append(menu);
    expect(await firesOn("c", false, [["c", {}]], () => input as never)).toEqual(
      []
    );
    expect(await firesOn("c", false, [["c", {}]], () => item as never)).toEqual(
      []
    );
    input.remove();
    menu.remove();
  });

  test("a mod shortcut still fires while typing", async () => {
    const input = window.document.createElement("input");
    window.document.body.append(input);
    expect(
      await firesOn("s", true, [["s", { metaKey: true }]], () => input as never)
    ).toEqual([0]);
    input.remove();
  });
});
