import { afterAll, expect, mock, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";

const { restore, window } = installDom();

afterAll(restore);

const ITEMS: readonly ScopeItem[] = [
  { id: "C1", name: "eng", meta: "14 members", selected: true },
  {
    id: "C2",
    name: "general",
    pendingMeta: "Will join",
    selected: false,
  },
  {
    id: "C3",
    name: "design",
    meta: "Slack Connect",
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
  const input = host.querySelector("input[cmdk-input]") as unknown as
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
  const button = [...host.querySelectorAll("button")].find((candidate) =>
    candidate.textContent?.startsWith(name)
  );
  if (!button) {
    throw new Error(`Missing ${name} button`);
  }
  return button as unknown as HTMLElement;
};

test("starts from the current choice and saves the whole set", async () => {
  const onSave = mock<(ids: readonly string[]) => void>();
  const host = await render(onSave);
  expect(host.textContent).toContain("1 of 3");
  expect(host.textContent).not.toContain("Will join");
  const rows = host.querySelectorAll('[role="option"]');
  await act(() => (rows[1] as unknown as HTMLElement).click());
  expect(host.textContent).toContain("2 of 3");
  expect(rows[1]?.textContent).toContain("Will join");
  await act(() => buttonNamed(host, "Start recording").click());
  expect(onSave).toHaveBeenCalledWith(["C1", "C2"]);
});

test("select all picks every item, Slack Connect ones included, then clears them", async () => {
  const onSave = mock<(ids: readonly string[]) => void>();
  const host = await render(onSave);
  const bulk = host.querySelectorAll(
    '[role="checkbox"]'
  )[0] as unknown as HTMLElement;
  expect(bulk.getAttribute("aria-checked")).toBe("mixed");
  expect(host.textContent).toContain("1 of 3");
  await act(() => bulk.click());
  expect(bulk.getAttribute("aria-checked")).toBe("true");
  expect(host.textContent).toContain("3 of 3");
  await act(() => buttonNamed(host, "Start recording").click());
  expect(onSave).toHaveBeenLastCalledWith(["C1", "C2", "C3"]);
  await act(() => bulk.click());
  expect(bulk.getAttribute("aria-checked")).toBe("false");
  await act(() => buttonNamed(host, "Start recording").click());
  expect(onSave).toHaveBeenLastCalledWith([]);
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
  expect(host.querySelectorAll('[role="option"]')).toHaveLength(1);
  await type(search, "billing");
  expect(host.textContent).toContain("No channels match “billing”");
});

const press = (input: HTMLInputElement, key: string) =>
  act(() => {
    input.dispatchEvent(
      new window.KeyboardEvent("keydown", { key, bubbles: true }) as never
    );
  });

test("arrow keys move through the matches and space toggles one", async () => {
  const onSave = mock<(ids: readonly string[]) => void>();
  const host = await render(onSave);
  const search = searchOf(host);
  await type(search, "#de");
  await press(search, "ArrowDown");
  await press(search, " ");
  expect(host.textContent).toContain("2 of 3");
  await type(search, "gen");
  await press(search, "ArrowDown");
  await press(search, " ");
  await act(() => buttonNamed(host, "Start recording").click());
  expect(onSave).toHaveBeenLastCalledWith(["C1", "C3", "C2"]);
});
