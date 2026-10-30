import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { useOperationOutcome } from "./use-operation-outcome";

function Form({ error }: { readonly error: Error }) {
  const { unresolved, onRejected } = useOperationOutcome(error);
  return (
    <>
      <input defaultValue="Preserve my edit" />
      <button disabled={unresolved} type="button">
        Save
      </button>
      <button onClick={onRejected} type="button">
        Confirm rejected receipt
      </button>
    </>
  );
}

test("a definitive rejected receipt unlocks edits, but a later unknown attempt remains blocked", async () => {
  const window = new Window();
  const previousAct = Object.getOwnPropertyDescriptor(
    globalThis,
    "IS_REACT_ACT_ENVIRONMENT"
  );
  Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
    configurable: true,
    value: true,
  });
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousDocument = Object.getOwnPropertyDescriptor(
    globalThis,
    "document"
  );
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: window,
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: window.document,
  });
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(() => root.render(<Form error={new Error("lost response")} />));
    expect(container.querySelector("button")?.disabled).toBe(true);
    await act(() => container.querySelectorAll("button")[1]?.click());
    expect(container.querySelector("button")?.disabled).toBe(false);
    expect(container.querySelector("input")?.value).toBe("Preserve my edit");
    await act(() =>
      root.render(<Form error={new Error("another lost response")} />)
    );
    expect(container.querySelector("button")?.disabled).toBe(true);
  } finally {
    await act(() => {
      root.unmount();
    });
    if (previousWindow) {
      Object.defineProperty(globalThis, "window", previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
    if (previousDocument) {
      Object.defineProperty(globalThis, "document", previousDocument);
    } else {
      Reflect.deleteProperty(globalThis, "document");
    }
    if (previousAct) {
      Object.defineProperty(
        globalThis,
        "IS_REACT_ACT_ENVIRONMENT",
        previousAct
      );
    } else {
      Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
    }
    await window.happyDOM.abort();
  }
});
