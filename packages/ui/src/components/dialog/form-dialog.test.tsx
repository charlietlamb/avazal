import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const window = new Window();
const globals = [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "Element",
  "Node",
  "HTMLFormElement",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "IS_REACT_ACT_ENVIRONMENT",
] as const;
const installed = [
  window,
  window.document,
  window.navigator,
  window.HTMLElement,
  window.Element,
  window.Node,
  window.HTMLFormElement,
  window.getComputedStyle.bind(window),
  window.requestAnimationFrame.bind(window),
  window.cancelAnimationFrame.bind(window),
  true,
];
const previous = globals.map((name) =>
  Object.getOwnPropertyDescriptor(globalThis, name)
);
for (const [index, name] of globals.entries()) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: installed[index],
  });
}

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

test("submitting the form runs onSubmit without a page submit", async () => {
  const { FormDialog } = await import(
    "@avazal/ui/components/dialog/form-dialog"
  );
  const submitted: string[] = [];
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as never);
  await act(() =>
    root.render(
      <FormDialog
        className="sm:max-w-76"
        noValidate
        onClose={() => undefined}
        onSubmit={() => submitted.push("submit")}
        open
        title="Pick a time"
      >
        <input name="when" />
      </FormDialog>
    )
  );
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  const form = window.document.querySelector("form");
  expect(form?.hasAttribute("novalidate")).toBe(true);
  expect(form?.className).toBe("grid gap-4");
  const event = new window.Event("submit", { bubbles: true, cancelable: true });
  await act(() => {
    form?.dispatchEvent(event);
  });
  expect(submitted).toEqual(["submit"]);
  expect(event.defaultPrevented).toBe(true);
  await act(() => root.unmount());
});
