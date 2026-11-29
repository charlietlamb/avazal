import { expect, test } from "bun:test";
import { toggled } from "@/components/tasks/menus/picker-menu";

test("toggling a multi-select keeps ids the column no longer offers", () => {
  const stored = ["billing", "Col0GONE"];
  expect(toggled(stored, "pricing", true)).toEqual([
    "billing",
    "Col0GONE",
    "pricing",
  ]);
  expect(toggled(stored, "billing", true)).toEqual(["Col0GONE"]);
});

test("a single select replaces whatever was stored", () => {
  expect(toggled(["Col0GONE"], "doing", false)).toEqual(["doing"]);
  expect(toggled(["doing"], "doing", false)).toEqual([]);
});
