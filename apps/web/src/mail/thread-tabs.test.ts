import { describe, expect, test } from "bun:test";
import {
  closeTab,
  MAX_TABS,
  openTab,
  type ThreadTab,
} from "@/mail/thread-tabs";

const tab = (id: string, subject = `Subject ${id}`): ThreadTab => ({
  id,
  subject,
  from: "Maya Chen",
  fromEmail: "maya@northwind.vc",
});

describe("openTab", () => {
  test("puts a new thread first", () => {
    expect(openTab([tab("a")], tab("b")).map(({ id }) => id)).toEqual([
      "b",
      "a",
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
    expect(next[0]?.id).toBe("new");
    expect(next.at(-1)?.id).toBe(String(MAX_TABS - 2));
  });
});

describe("closeTab", () => {
  test("moves to the tab on the right", () => {
    expect(closeTab([tab("a"), tab("b"), tab("c")], "b")).toEqual({
      tabs: [tab("a"), tab("c")],
      next: "c",
    });
  });

  test("moves to the tab on the left when closing the last one", () => {
    expect(closeTab([tab("a"), tab("b")], "b").next).toBe("a");
  });

  test("returns no next tab when none are left", () => {
    expect(closeTab([tab("a")], "a")).toEqual({ tabs: [], next: null });
  });

  test("ignores an unknown id", () => {
    const tabs = [tab("a")];
    expect(closeTab(tabs, "z")).toEqual({ tabs, next: null });
  });
});
