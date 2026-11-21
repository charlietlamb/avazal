import { afterAll, expect, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const { restore, window } = installDom();

afterAll(restore);

const key = (item: string) => item;

test("a removed row collapses out before it unmounts", async () => {
  const { Leaving } = await import("@avazal/ui/components/leaving");
  const { useLeaving } = await import("@avazal/ui/hooks/use-leaving");
  function List({ items }: { readonly items: readonly string[] }) {
    const rows = useLeaving(items, key);
    return rows.items.map((item) => (
      <Leaving
        key={item}
        leaving={rows.leaving(item)}
        onLeft={() => rows.left(item)}
      >
        <span>{item}</span>
      </Leaving>
    ));
  }
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as never);
  const shown = () =>
    [...container.querySelectorAll("span")].map((span) => span.textContent);
  const wrapperOf = (text: string) =>
    [...container.querySelectorAll("span")].find(
      (span) => span.textContent === text
    )?.parentElement?.parentElement;

  await act(() => root.render(<List items={["a", "b", "c"]} />));
  await act(() => root.render(<List items={["a", "c"]} />));
  expect(shown()).toEqual(["a", "b", "c"]);
  expect(wrapperOf("b")?.className).toContain("opacity-0");
  expect(wrapperOf("b")?.className).toContain("grid-rows-[0fr]");
  expect(wrapperOf("b")?.hasAttribute("inert")).toBe(true);
  expect(wrapperOf("a")?.className).toContain("grid-rows-[1fr]");

  await act(() => {
    wrapperOf("b")?.dispatchEvent(
      new window.Event("transitionend", { bubbles: true }) as never
    );
  });
  expect(shown()).toEqual(["a", "c"]);
  await act(() => root.unmount());
});
