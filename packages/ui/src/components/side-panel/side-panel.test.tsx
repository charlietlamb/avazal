import { afterAll, expect, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const { restore, window } = installDom();

afterAll(restore);

test("the side panel draws the shared header and closes from esc", async () => {
  const { SidePanel } = await import(
    "@avazal/ui/components/side-panel/side-panel"
  );
  const closed: string[] = [];
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as never);
  await act(() =>
    root.render(
      <SidePanel onClose={() => closed.push("close")} open>
        <SidePanel.Header>
          <SidePanel.Title>Contact</SidePanel.Title>
          <SidePanel.Close label="Close contact" />
        </SidePanel.Header>
        <SidePanel.Description>About this person</SidePanel.Description>
      </SidePanel>
    )
  );
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  const popup = window.document.querySelector('[data-slot="sheet-content"]');
  expect(popup?.getAttribute("data-side")).toBe("right");
  expect(popup?.className).toContain("sm:data-[side=right]:w-90");
  expect(window.document.querySelector('[data-slot="sheet-close"]')).toBeNull();
  const header = popup?.querySelector("header");
  expect(header?.className).toBe(
    "flex h-12 shrink-0 items-center justify-between border-border border-b pr-3 pl-5"
  );
  expect(header?.querySelector("h2")?.textContent).toBe("Contact");
  expect(
    popup?.querySelector('[data-slot="sheet-description"]')?.className
  ).toContain("sr-only");
  const close = header?.querySelector('button[aria-label="Close contact"]');
  expect(close?.textContent).toBe("esc");
  await act(() => {
    (close as unknown as HTMLButtonElement | undefined)?.click();
  });
  expect(closed).toEqual(["close"]);
  await act(() => root.unmount());
});
