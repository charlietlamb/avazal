import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  closeNewMessage,
  openNewMessage,
  useNewMessageOpen,
} from "@/chat/channels/new-message-dialog";

function Probe() {
  return useNewMessageOpen() ? "open" : "closed";
}

test("the new message dialog flag re-renders its readers on open and close", async () => {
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
  const container = window.document.createElement("div");
  const root = createRoot(container as never);
  try {
    await act(() => root.render(<Probe />));
    expect(container.textContent).toBe("closed");
    await act(openNewMessage);
    expect(container.textContent).toBe("open");
    await act(openNewMessage);
    expect(container.textContent).toBe("open");
    await act(closeNewMessage);
    expect(container.textContent).toBe("closed");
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
