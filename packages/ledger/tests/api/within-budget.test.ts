import { expect, test } from "bun:test";
import { edgesWithin, withMore } from "../../src/api/services/within-budget";

test("a page with a next cursor says more results exist", () => {
  expect(withMore({ items: [1], nextCursor: "next" }).hint).toBe(
    "More results exist beyond this page; pass nextCursor to read them."
  );
  expect(withMore({ items: [1], nextCursor: null }).hint).toBeUndefined();
  expect(withMore({ items: [1], nextCursor: "next", hint: "cut" }).hint).toBe(
    "cut"
  );
});

const items = Array.from(
  { length: 400 },
  (_, index) => `${index}:${"x".repeat(2000)}`
);
const numberOf = (item: string) => Number(item.split(":")[0]);

test("an over-budget list keeps the first item and the latest that fit", () => {
  const view = edgesWithin(1)(items, (kept) => ({ kept }), "ask for less.");
  const kept = view.kept.map(numberOf);
  expect(kept.length).toBeGreaterThan(1);
  expect(kept.length).toBeLessThan(items.length);
  expect(kept[0]).toBe(0);
  expect(kept.slice(1)).toEqual(
    Array.from(
      { length: kept.length - 1 },
      (_, index) => items.length - kept.length + 1 + index
    )
  );
  expect(view.hint).toBe(
    `Showing the first and latest ${kept.length} of ${items.length}; ask for less.`
  );
});

test("a list within budget is kept whole without a hint", () => {
  const view = edgesWithin(1)(items.slice(0, 3), (kept) => ({ kept }), "");
  expect(view.kept.map(numberOf)).toEqual([0, 1, 2]);
  expect(view.hint).toBeUndefined();
});
