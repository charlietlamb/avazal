import { afterAll, expect, mock, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";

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

const ITEMS: readonly ScopeItem[] = [
  { id: "C1", name: "eng", glyph: "#", meta: "14 members", selected: true },
  { id: "C2", name: "general", glyph: "#", selected: false },
  {
    id: "C3",
    name: "design",
    glyph: "#",
    meta: "Shared",
    locked: "Shared with another workspace, can’t be recorded",
    selected: false,
  },
];

const render = async (onSave: (ids: readonly string[]) => void) => {
  const { ScopeChooser } = await import(
    "@/ledger/features/sources/scope-chooser"
  );
  const host = window.document.createElement("main");
  window.document.body.append(host);
  const root = createRoot(host as never);
  await act(() =>
    root.render(
      <ScopeChooser
        confirmLabel="Start recording"
        disabled={false}
        items={ITEMS}
        noun="channels"
        onLater={() => undefined}
        onSave={onSave}
        pending={false}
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

const buttonNamed = (
  host: Awaited<ReturnType<typeof render>>,
  name: string
) => {
  const button = [...host.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.startsWith(name)
  );
  if (!button) {
    throw new Error(`Missing ${name} button`);
  }
  return button as unknown as HTMLElement;
};

test("starts from the current choice and saves the whole set", async () => {
  const onSave = mock<(ids: readonly string[]) => void>();
  const host = await render(onSave);
  expect(host.textContent).toContain("1 of 2");
  const rows = host.querySelectorAll('[role="checkbox"]');
  await act(() => (rows[2] as unknown as HTMLElement).click());
  expect(host.textContent).toContain("2 of 2");
  await act(() => buttonNamed(host, "Start recording").click());
  expect(onSave).toHaveBeenCalledWith(["C1", "C2"]);
});

test("select all picks every unlocked item, then clears them", async () => {
  const onSave = mock<(ids: readonly string[]) => void>();
  const host = await render(onSave);
  const bulk = host.querySelectorAll(
    '[role="checkbox"]'
  )[0] as unknown as HTMLElement;
  expect(bulk.getAttribute("aria-checked")).toBe("mixed");
  expect(host.textContent).toContain("1 of 2");
  await act(() => bulk.click());
  expect(bulk.getAttribute("aria-checked")).toBe("true");
  expect(host.textContent).toContain("2 of 2");
  await act(() => buttonNamed(host, "Start recording").click());
  expect(onSave).toHaveBeenLastCalledWith(["C1", "C2"]);
  await act(() => bulk.click());
  expect(bulk.getAttribute("aria-checked")).toBe("false");
  await act(() => buttonNamed(host, "Start recording").click());
  expect(onSave).toHaveBeenLastCalledWith([]);
});

test("a locked row can't be checked", async () => {
  const host = await render(() => undefined);
  const locked = host.querySelectorAll(
    '[role="checkbox"]'
  )[3] as unknown as HTMLElement;
  expect(locked.getAttribute("aria-disabled")).toBe("true");
  await act(() => locked.click());
  expect(locked.getAttribute("aria-checked")).toBe("false");
});

test("searching scopes select all to the matches", async () => {
  const onSave = mock<(ids: readonly string[]) => void>();
  const host = await render(onSave);
  await type(searchOf(host), "gen");
  expect(host.textContent).toContain("Select 1 matching");
  const bulk = host.querySelectorAll(
    '[role="checkbox"]'
  )[0] as unknown as HTMLElement;
  await act(() => bulk.click());
  await act(() => buttonNamed(host, "Start recording").click());
  expect(onSave).toHaveBeenLastCalledWith(["C1", "C2"]);
});

test("filters by name and says when nothing matches", async () => {
  const host = await render(() => undefined);
  const search = searchOf(host);
  await type(search, "des");
  expect(host.querySelectorAll('[role="checkbox"]')).toHaveLength(2);
  await type(search, "billing");
  expect(host.textContent).toContain("No channels match “billing”");
});
