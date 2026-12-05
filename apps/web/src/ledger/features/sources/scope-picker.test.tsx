import { afterAll, expect, mock, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";

const { restore, window } = installDom();

afterAll(restore);

const ITEMS: readonly ScopeItem[] = [
  { id: "C1", name: "eng", glyph: "#", meta: "14 members", selected: true },
  { id: "C2", name: "general", glyph: "#", selected: false },
  { id: "C3", name: "design", glyph: "#", selected: false },
];

const render = async (onToggle: (item: ScopeItem, on: boolean) => void) => {
  const { ScopePicker } = await import(
    "@/ledger/features/sources/scope-picker"
  );
  const host = window.document.createElement("main");
  window.document.body.append(host);
  const root = createRoot(host as never);
  await act(() =>
    root.render(
      <ScopePicker
        disabled={false}
        items={ITEMS}
        label="Channels"
        noun="channels"
        onToggle={onToggle}
      />
    )
  );
  return host;
};

const type = (input: HTMLInputElement, value: string) =>
  act(() => {
    const dispatch = (name: string) =>
      input.dispatchEvent(new window.Event(name, { bubbles: true }) as never);
    dispatch("focusin");
    Reflect.set(window.HTMLInputElement.prototype, "value", value, input);
    dispatch("input");
    dispatch("keyup");
  });

const searchOf = (host: Awaited<ReturnType<typeof render>>) => {
  const input = host.querySelector('input[type="search"]') as unknown as
    | HTMLInputElement
    | undefined;
  if (!input) {
    throw new Error("Missing search input");
  }
  Object.assign(input, {
    attachEvent: () => undefined,
    detachEvent: () => undefined,
  });
  return input;
};

test("shows the picked count and toggles a row", async () => {
  const onToggle = mock<(item: ScopeItem, on: boolean) => void>();
  const host = await render(onToggle);
  expect(host.textContent).toContain("1 of 3");
  const rows = host.querySelectorAll('[role="checkbox"]');
  expect(rows).toHaveLength(3);
  expect(rows[0]?.getAttribute("aria-checked")).toBe("true");
  await act(() => (rows[1] as unknown as HTMLElement).click());
  expect(onToggle).toHaveBeenCalledWith(ITEMS[1], true);
});

test("filters by name and says when nothing matches", async () => {
  const host = await render(() => undefined);
  const search = searchOf(host);
  await type(search, "des");
  expect(host.querySelectorAll('[role="checkbox"]')).toHaveLength(1);
  await type(search, "billing");
  expect(host.textContent).toContain("No channels match “billing”");
});
