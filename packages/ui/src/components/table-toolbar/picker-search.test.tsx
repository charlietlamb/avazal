import { expect, test } from "bun:test";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const window = new Window();
for (const [name, value] of Object.entries({
  IS_REACT_ACT_ENVIRONMENT: true,
  document: window.document,
  window,
})) {
  Object.defineProperty(globalThis, name, { configurable: true, value });
}

test("Enter submits the search without reaching the surrounding form", async () => {
  const outer = document.createElement("div");
  const container = outer.appendChild(document.createElement("div"));
  const submitted: string[] = [];
  const bubbled: string[] = [];
  outer.addEventListener("keydown", (event) =>
    bubbled.push((event as KeyboardEvent).key)
  );
  const root = createRoot(container);
  await act(() =>
    root.render(
      <PickerSearch
        label="Find a person"
        onChange={() => undefined}
        onSubmit={() => submitted.push("enter")}
        value="ch"
      />
    )
  );
  await act(() =>
    container
      .querySelector("input")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Enter" })
      )
  );
  expect(submitted).toEqual(["enter"]);
  expect(bubbled).toEqual([]);
  await act(() => root.unmount());
});
