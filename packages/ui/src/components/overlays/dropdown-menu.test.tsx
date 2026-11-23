import { afterAll, expect, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const { restore, window } = installDom();

const previousObserver = Object.getOwnPropertyDescriptor(
  globalThis,
  "MutationObserver"
);
Object.defineProperty(globalThis, "MutationObserver", {
  configurable: true,
  value: window.MutationObserver,
});

afterAll(async () => {
  if (previousObserver) {
    Object.defineProperty(globalThis, "MutationObserver", previousObserver);
  } else {
    Reflect.deleteProperty(globalThis, "MutationObserver");
  }
  await restore();
});

for (const disabled of [false, true]) {
  test(`a cold dropdown handles programmatic click with disabled=${disabled}`, async () => {
    const {
      DropdownMenu,
      DropdownMenuTrigger,
      DropdownMenuContent,
      DropdownMenuItem,
    } = await import("@avazal/ui/components/overlays/dropdown-menu");
    const host = window.document.createElement("div");
    window.document.body.append(host);
    const root = createRoot(host as never);
    try {
      await act(() =>
        root.render(
          <DropdownMenu>
            <DropdownMenuTrigger disabled={disabled}>
              Filter
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>Due date</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      );
      expect(window.document.querySelector('[role="menu"]')).toBeNull();
      const trigger = host.querySelector("button");
      expect(trigger).not.toBeNull();
      await act(() => trigger?.click());
      await act(() => new Promise((resolve) => setTimeout(resolve, 40)));
      expect(window.document.querySelector('[role="menu"]') !== null).toBe(
        !disabled
      );
    } finally {
      await act(() => root.unmount());
      host.remove();
    }
  });
}
