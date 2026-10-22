import { describe, expect, test } from "bun:test";
import { fitTabs, MIN_TAB_WIDTH, tabSlots } from "@/mail/tab-fit";
import type { ThreadTab } from "@/mail/thread-tabs";

const tab = (id: string): ThreadTab => ({
  id,
  subject: id,
  from: id,
  fromEmail: `${id}@avazal.test`,
});

const twelve = Array.from({ length: 12 }, (_, index) => tab(`t${index}`));

describe("tabSlots", () => {
  test("every tab shows when all fit at the minimum width", () => {
    expect(tabSlots({ count: 3, fixed: 0, room: 1000 })).toBe(3);
  });

  test("leaves room for the more chip once tabs overflow", () => {
    const room = 30 + 8 * (MIN_TAB_WIDTH + 2);
    expect(tabSlots({ count: 12, fixed: 0, room })).toBe(7);
  });

  test("always keeps one slot", () => {
    expect(tabSlots({ count: 4, fixed: 0, room: 20 })).toBe(1);
  });
});

describe("fitTabs", () => {
  test("keeps order and hides the overflow", () => {
    const { visible, hidden } = fitTabs(twelve, "t1", 7);
    expect([visible.map((t) => t.id), hidden.map((t) => t.id)]).toEqual([
      ["t0", "t1", "t2", "t3", "t4", "t5", "t6"],
      ["t7", "t8", "t9", "t10", "t11"],
    ]);
  });

  test("an overflowed active tab takes the last visible slot", () => {
    const { visible, hidden } = fitTabs(twelve, "t10", 3);
    expect([visible.map((t) => t.id), hidden.at(-1)?.id]).toEqual([
      ["t0", "t1", "t10"],
      "t11",
    ]);
  });
});
