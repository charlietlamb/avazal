import { expect, test } from "bun:test";
import { unreadWindow } from "../../src/services/reconcile/read-refresh";

const unread = Array.from({ length: 45 }, (_, index) => `chcv_${index}`);

test("a short unread list is refreshed whole", () => {
  expect(unreadWindow(unread.slice(0, 5), 40)).toEqual(unread.slice(0, 5));
});

test("successive refreshes rotate until every unread row is covered", () => {
  const covered = new Set<string>();
  for (const offset of [0, 20, 40]) {
    const window = unreadWindow(unread, offset);
    expect(window.length).toBe(20);
    for (const id of window) {
      covered.add(id);
    }
  }
  expect(covered.size).toBe(unread.length);
  expect(unreadWindow(unread, 40).slice(0, 6)).toEqual([
    ...unread.slice(40),
    ...unread.slice(0, 1),
  ]);
});
