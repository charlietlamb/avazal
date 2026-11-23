import { expect, test } from "bun:test";
import { createLiveRows } from "./live-rows";

test("notifies only rows whose visibility changed", () => {
  const rows = createLiveRows();
  const changes: string[] = [];
  rows.subscribe("first", () => changes.push("first"));
  rows.subscribe("second", () => changes.push("second"));
  rows.show(["first"]);
  rows.show(["first"]);
  rows.show(["second"]);
  expect(changes).toEqual(["first", "first", "second"]);
  expect(rows.has("first")).toBe(false);
  expect(rows.has("second")).toBe(true);
});

test("keeps identical rows in separate tables independent and unsubscribes", () => {
  const first = createLiveRows();
  const second = createLiveRows();
  let changes = 0;
  const stop = first.subscribe("same", () => {
    changes += 1;
  });
  first.show(["same"]);
  expect(second.has("same")).toBe(false);
  stop();
  first.show([]);
  expect(changes).toBe(1);
});
