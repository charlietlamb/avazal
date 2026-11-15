import { describe, expect, test } from "bun:test";
import { tabGroup } from "@/tabs/bar/tab-group";
import {
  closeTab,
  fillTab,
  MAX_TABS,
  navigateTab,
  openTab,
  replaceTab,
  stepTab,
} from "@/tabs/bar/tab-list";
import {
  type BlankTab,
  CHAT_HOME_TAB,
  MAIL_HOME_TAB,
  sectionTab,
  settingsTab,
  type ThreadTab,
} from "@/tabs/store/tab-schema";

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

describe("settings tab", () => {
  test("stays one tab that follows the open section", () => {
    const tabs = openTab(
      [tab("a"), settingsTab("profile")],
      settingsTab("drafts")
    );
    expect(tabs).toEqual([tab("a"), settingsTab("drafts")]);
    expect(tabGroup(settingsTab("drafts"))).toBe("Settings");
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

describe("tabGroup", () => {
  test("groups the chat home under Chat and mail tabs under Mail", () => {
    expect(
      [CHAT_HOME_TAB, tab("a"), sectionTab("drafts")].map(tabGroup)
    ).toEqual(["Chat", "Mail", "Mail"]);
  });
});

test("Activity closes and reopens through the same tab list", () => {
  const tabs = [CHAT_HOME_TAB, tab("a")];
  const closed = closeTab(tabs, CHAT_HOME_TAB.id);
  expect(closed.tabs).toEqual([tab("a")]);
  expect(closed.next).toEqual(tab("a"));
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

  test("an email opened from the Inbox takes the Inbox's tab", () => {
    expect(
      navigateTab([MAIL_HOME_TAB, tab("a")], MAIL_HOME_TAB.id, tab("e")).map(
        ({ id }) => id
      )
    ).toEqual(["e", "a"]);
  });

  test("adds a tab when moving to another app", () => {
    expect(
      navigateTab([tab("a")], "a", sectionTab("calendar")).map(({ id }) => id)
    ).toEqual(["a", "calendar"]);
  });
});
