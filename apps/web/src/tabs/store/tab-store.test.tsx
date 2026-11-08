import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { ThreadTab } from "@/tabs/store/tab-schema";
import {
  afterNavigate,
  beforeNavigate,
  forgetTab,
  hideBlankTab,
  keepOnlyTab,
  openBlankTab,
  openTabs,
  rememberOpenTab,
  rememberTab,
  replaceTabOnOpen,
  setCurrentTab,
  showNewTab,
  useDismissedTab,
} from "@/tabs/store/tab-store";

const tab = (id: string): ThreadTab => ({
  id,
  subject: `Subject ${id}`,
  from: "Maya Chen",
  fromEmail: "maya@northwind.vc",
});

const ids = () => openTabs().map((open) => open.id);

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

const start = (...tabs: readonly ThreadTab[]) => {
  for (const open of tabs) {
    rememberOpenTab(open);
  }
};

beforeEach(() => {
  setCurrentTab("none");
  hideBlankTab();
  keepOnlyTab(null);
});

describe("blank tabs", () => {
  test("showing the new tab reuses an open blank tab", () => {
    start(tab("a"));
    showNewTab();
    const blank = ids()[1];
    expect(blank).toStartWith("blank:");

    showNewTab();

    expect(ids()).toEqual(["a", blank]);
  });

  test("the shown blank tab is filled by the next navigation", async () => {
    start(tab("a"));
    openBlankTab();
    const blank = ids()[1];
    expect(blank).toStartWith("blank:");

    beforeNavigate();
    rememberTab(tab("b"));
    afterNavigate();
    await nextTask();

    expect(ids()).toEqual(["a", "b"]);
  });

  test("the blank tab is dropped when the navigation lands on an open tab", async () => {
    start(tab("a"));
    openBlankTab();

    beforeNavigate();
    rememberOpenTab(tab("a"));
    expect(ids()).toHaveLength(2);
    afterNavigate();
    await nextTask();

    expect(ids()).toEqual(["a"]);
  });
});

describe("replaceTabOnOpen", () => {
  test("swaps the tab in place when the expected thread is remembered", () => {
    start(tab("a"), tab("b"));
    replaceTabOnOpen("a", "c");
    rememberTab(tab("c"));
    expect(ids()).toEqual(["c", "b"]);
  });
});

describe("forgetTab", () => {
  const window = new Window();
  const saved = {
    act: Object.getOwnPropertyDescriptor(
      globalThis,
      "IS_REACT_ACT_ENVIRONMENT"
    ),
    document: Object.getOwnPropertyDescriptor(globalThis, "document"),
    window: Object.getOwnPropertyDescriptor(globalThis, "window"),
  };
  const define = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { configurable: true, value });
  const restore = (name: string, descriptor?: PropertyDescriptor) =>
    descriptor === undefined
      ? Reflect.deleteProperty(globalThis, name)
      : Object.defineProperty(globalThis, name, descriptor);

  beforeAll(() => {
    define("IS_REACT_ACT_ENVIRONMENT", true);
    define("window", window);
    define("document", window.document);
  });

  afterAll(() => {
    restore("IS_REACT_ACT_ENVIRONMENT", saved.act);
    restore("window", saved.window);
    restore("document", saved.document);
  });

  test("closing the current tab marks it dismissed and returns the next", async () => {
    const seen: { dismissed: string | null } = { dismissed: null };
    function Probe() {
      seen.dismissed = useDismissedTab();
      return null;
    }
    const root = createRoot(document.createElement("div"));
    await act(() => root.render(<Probe />));
    start(tab("a"), tab("b"));
    setCurrentTab("a");

    const closed: { next: ReturnType<typeof forgetTab> } = { next: null };
    await act(() => {
      closed.next = forgetTab("a");
    });

    expect(closed.next).toEqual(tab("b"));
    expect(ids()).toEqual(["b"]);
    expect(seen.dismissed).toBe("a");
    await act(() => root.unmount());
  });
});
