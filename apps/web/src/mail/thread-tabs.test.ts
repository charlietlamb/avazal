import { describe, expect, test } from "bun:test";
import {
  closeTab,
  MAX_TABS,
  openTab,
  replaceTab,
  sectionTab,
  stepTab,
  type ThreadTab,
} from "@/mail/thread-tabs";

const tab = (id: string, subject = `Subject ${id}`): ThreadTab => ({
  id,
  subject,
  from: "Maya Chen",
  fromEmail: "maya@northwind.vc",
});

describe("openTab", () => {
  test("puts a new thread last", () => {
    expect(openTab([tab("a")], tab("b")).map(({ id }) => id)).toEqual([
      "a",
      "b",
    ]);
  });

  test("keeps the same array when the thread is already open unchanged", () => {
    const tabs = [tab("a"), tab("b")];
    expect(openTab(tabs, tab("a"))).toBe(tabs);
  });

  test("updates the subject in place", () => {
    const tabs = [tab("a"), tab("b")];
    expect(openTab(tabs, tab("a", "Renamed"))).toEqual([
      tab("a", "Renamed"),
      tab("b"),
    ]);
  });

  test("drops the oldest tab past the cap", () => {
    const tabs = Array.from({ length: MAX_TABS }, (_, index) =>
      tab(String(index))
    );
    const next = openTab(tabs, tab("new"));
    expect(next).toHaveLength(MAX_TABS);
    expect(next.at(-1)?.id).toBe("new");
    expect(next[0]?.id).toBe("1");
  });
});

describe("closeTab", () => {
  test("moves to the tab on the right", () => {
    expect(closeTab([tab("a"), tab("b"), tab("c")], "b")).toEqual({
      tabs: [tab("a"), tab("c")],
      next: tab("c"),
    });
  });

  test("moves to the tab on the left when closing the last one", () => {
    expect(closeTab([tab("a"), tab("b")], "b").next?.id).toBe("a");
  });

  test("returns no next tab when none are left", () => {
    expect(closeTab([tab("a")], "a")).toEqual({ tabs: [], next: null });
  });

  test("ignores an unknown id", () => {
    const tabs = [tab("a")];
    expect(closeTab(tabs, "z")).toEqual({ tabs, next: null });
  });
});

describe("replaceTab", () => {
  test("swaps the tab in place", () => {
    expect(
      replaceTab([tab("a"), tab("b"), tab("c")], "b", tab("x")).map(
        ({ id }) => id
      )
    ).toEqual(["a", "x", "c"]);
  });

  test("keeps an already open thread where it is", () => {
    expect(
      replaceTab([tab("a"), tab("b")], "a", tab("b")).map(({ id }) => id)
    ).toEqual(["a", "b"]);
  });

  test("appends when the tab to replace is gone", () => {
    expect(replaceTab([tab("a")], "z", tab("x")).map(({ id }) => id)).toEqual([
      "a",
      "x",
    ]);
  });
});

describe("section tabs", () => {
  test("opening an open section keeps the tabs", () => {
    const tabs = [tab("a"), sectionTab("drafts")];
    expect(openTab(tabs, sectionTab("drafts"))).toBe(tabs);
  });

  test("a section opens last", () => {
    expect(
      openTab([tab("a")], sectionTab("calendar")).map(({ id }) => id)
    ).toEqual(["a", "calendar"]);
  });
});

describe("stepTab", () => {
  const tabs = [tab("a"), sectionTab("calendar"), tab("b")];

  test("moves right from home", () => {
    expect(stepTab(tabs, null, 1)?.id).toBe("a");
  });

  test("moves left onto home", () => {
    expect(stepTab(tabs, "a", -1)).toBeNull();
  });

  test("moves through a section", () => {
    expect(stepTab(tabs, "calendar", 1)?.id).toBe("b");
  });

  test("stops at the ends", () => {
    expect(stepTab(tabs, "b", 1)).toBeUndefined();
    expect(stepTab(tabs, null, -1)).toBeUndefined();
  });
});
