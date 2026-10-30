import { describe, expect, test } from "bun:test";
import {
  type BlankTab,
  CHAT_HOME_TAB,
  closeTab,
  fillTab,
  insertTabAfter,
  MAX_TABS,
  menuTabs,
  navigateTab,
  openTab,
  replaceTab,
  sectionTab,
  shownRange,
  stepTab,
  type ThreadTab,
  tabCapacity,
  tabGroup,
} from "@/tabs/tab-model";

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

describe("tabCapacity", () => {
  test("fits every tab when there is room", () => {
    expect(tabCapacity(1000, 3)).toBe(3);
  });

  test("leaves room for the menu once tabs overflow", () => {
    expect(tabCapacity(500, 10)).toBe(3);
    expect(tabCapacity(500 + 34, 10)).toBe(4);
  });

  test("keeps one tab when there is no room for a full one", () => {
    expect(tabCapacity(20, 4)).toBe(1);
    expect(tabCapacity(20, 0)).toBe(0);
  });
});

describe("shownRange", () => {
  test("keeps the current window while the active tab is inside it", () => {
    expect(shownRange(10, 4, 3, 2)).toEqual({ start: 2, end: 6 });
    expect(shownRange(10, 4, 5, 2)).toEqual({ start: 2, end: 6 });
  });

  test("moves the window only as far as needed to show the active tab", () => {
    expect(shownRange(10, 4, 1, 3)).toEqual({ start: 1, end: 5 });
    expect(shownRange(10, 4, 8, 2)).toEqual({ start: 5, end: 9 });
  });

  test("clamps a stale window to the tabs that exist", () => {
    expect(shownRange(6, 4, -1, 5)).toEqual({ start: 2, end: 6 });
  });

  test("shows everything that fits", () => {
    expect(shownRange(3, 5, 2)).toEqual({ start: 0, end: 3 });
  });

  test("keeps the leading tabs while the active one is among them", () => {
    expect(shownRange(10, 4, 2)).toEqual({ start: 0, end: 4 });
  });

  test("slides so the active tab is the last one shown", () => {
    expect(shownRange(10, 4, 7)).toEqual({ start: 4, end: 8 });
  });

  test("shows the leading tabs when nothing is active", () => {
    expect(shownRange(10, 4, -1)).toEqual({ start: 0, end: 4 });
  });

  test("shows nothing without room", () => {
    expect(shownRange(10, 0, 3)).toEqual({ start: 0, end: 0 });
  });
});

describe("menuTabs", () => {
  test("lists the chat home first, grouped under Chat", () => {
    const listed = menuTabs([CHAT_HOME_TAB, tab("a"), sectionTab("drafts")]);
    expect(listed[0]).toEqual(CHAT_HOME_TAB);
    expect(listed.map(tabGroup)).toEqual(["Chat", "Mail", "Mail"]);
  });
});

test("Activity closes and reopens through the same tab list", () => {
  const tabs = [CHAT_HOME_TAB, tab("a")];
  const closed = closeTab(tabs, CHAT_HOME_TAB.id);
  expect(closed.tabs).toEqual([tab("a")]);
  expect(closed.next).toEqual(tab("a"));
  expect(menuTabs(closed.tabs)).toEqual([tab("a")]);
  expect(openTab(closed.tabs, CHAT_HOME_TAB)).toEqual([
    tab("a"),
    CHAT_HOME_TAB,
  ]);
  expect(closeTab([CHAT_HOME_TAB], CHAT_HOME_TAB.id)).toEqual({
    tabs: [],
    next: null,
  });
});

const blank: BlankTab = { id: "blank:1", kind: "blank" };

describe("insertTabAfter", () => {
  test("opens the blank tab right after the active one", () => {
    expect(
      insertTabAfter([tab("a"), tab("b")], blank, "a").map(({ id }) => id)
    ).toEqual(["a", "blank:1", "b"]);
  });

  test("puts it last when the active tab isn't open", () => {
    expect(insertTabAfter([tab("a")], blank, null).map(({ id }) => id)).toEqual(
      ["a", "blank:1"]
    );
  });
});

describe("fillTab", () => {
  test("replaces the blank tab in place", () => {
    expect(
      fillTab([tab("a"), blank, tab("b")], blank.id, tab("c")).map(
        ({ id }) => id
      )
    ).toEqual(["a", "c", "b"]);
  });

  test("drops the blank tab when the destination is already open", () => {
    expect(
      fillTab([tab("a"), blank, tab("b")], blank.id, tab("a")).map(
        ({ id }) => id
      )
    ).toEqual(["a", "b"]);
  });
});

describe("navigateTab", () => {
  test("replaces the current tab from the same app in place", () => {
    expect(
      navigateTab([tab("a"), tab("b")], "a", tab("c")).map(({ id }) => id)
    ).toEqual(["c", "b"]);
  });

  test("switches to an open tab without replacing", () => {
    expect(
      navigateTab([tab("a"), tab("b")], "a", tab("b")).map(({ id }) => id)
    ).toEqual(["a", "b"]);
  });

  test("keeps home tabs and adds the destination", () => {
    expect(
      navigateTab([CHAT_HOME_TAB, tab("a")], CHAT_HOME_TAB.id, tab("c")).map(
        ({ id }) => id
      )
    ).toEqual([CHAT_HOME_TAB.id, "a", "c"]);
  });

  test("adds a tab when moving to another app", () => {
    expect(
      navigateTab([tab("a")], "a", sectionTab("calendar")).map(({ id }) => id)
    ).toEqual(["a", "calendar"]);
  });
});
