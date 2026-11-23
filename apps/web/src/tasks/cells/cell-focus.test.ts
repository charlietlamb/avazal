import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { focusCell } from "./cell-focus";

let restore = () => undefined;
afterEach(() => restore());

const setup = () => {
  const window = new Window();
  const frames: FrameRequestCallback[] = [];
  const globals = {
    document: window.document,
    CSS: window.CSS,
    HTMLTableElement: window.HTMLTableElement,
    CustomEvent: window.CustomEvent,
    requestAnimationFrame: (callback: FrameRequestCallback) =>
      frames.push(callback),
  };
  const previous = Object.keys(globals).map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
  );
  restore = () => {
    for (const [key, descriptor] of previous) {
      if (descriptor === undefined) {
        Reflect.deleteProperty(globalThis, key);
      } else {
        Object.defineProperty(globalThis, key, descriptor);
      }
    }
    return;
  };
  Object.assign(globalThis, globals);
  window.document.body.innerHTML = ["first", "second"]
    .map(
      (id) =>
        `<table id="${id}"><tbody><tr data-row="same"><td><button data-cell="same:title">Title</button></td></tr></tbody></table>`
    )
    .join("");
  return { window, frames };
};

test("focus stays in the active copy of a split table", () => {
  const { window } = setup();
  const second = window.document
    .querySelector("#second")
    ?.querySelector("button");
  second?.focus();
  focusCell("same", "title");
  expect(window.document.activeElement === second).toBe(true);
});

test("reveals a hidden row only in its owner before the deferred focus", () => {
  const { window, frames } = setup();
  const second = window.document.querySelector(
    "#second"
  ) as unknown as HTMLTableElement;
  second.innerHTML = "";
  const reveals: string[] = [];
  window.document
    .querySelector("#first")
    ?.addEventListener("todo-reveal-row", () => reveals.push("wrong"));
  second.addEventListener("todo-reveal-row", () => {
    reveals.push("second");
    second.innerHTML =
      '<tbody><tr><td><button data-cell="hidden:title">Hidden</button></td></tr></tbody>';
  });
  focusCell("hidden", "title", second);
  frames[0]?.(0);
  expect(reveals).toEqual(["second"]);
  expect(
    window.document.activeElement ===
      (second.querySelector("button") as unknown)
  ).toBe(true);
});
