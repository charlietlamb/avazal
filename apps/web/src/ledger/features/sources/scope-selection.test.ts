import { describe, expect, test } from "bun:test";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { bulkOf, withToggled } from "@/ledger/features/sources/scope-selection";

const item = (id: string, locked?: string): ScopeItem => ({
  id,
  name: id,
  selected: false,
  ...(locked === undefined ? {} : { locked }),
});

const ITEMS = [
  item("eng"),
  item("design"),
  item("deploys"),
  item("ext", "Shared"),
];

describe("bulkOf", () => {
  test("none selected", () => {
    expect(bulkOf(ITEMS, new Set())).toEqual({
      ids: ["eng", "design", "deploys"],
      picked: 0,
      total: 3,
      check: "none",
    });
  });

  test("partial selection is indeterminate", () => {
    expect(bulkOf(ITEMS, new Set(["eng"])).check).toBe("some");
  });

  test("all internal channels counts as all, ignoring the locked shared one", () => {
    const bulk = bulkOf(ITEMS, new Set(["eng", "design", "deploys"]));
    expect(bulk.check).toBe("all");
    expect(bulk.picked).toBe(3);
  });

  test("filtered results scope the counts to what is shown", () => {
    const shown = ITEMS.filter(({ id }) => id.startsWith("de"));
    expect(bulkOf(shown, new Set(["eng", "design"]))).toEqual({
      ids: ["design", "deploys"],
      picked: 1,
      total: 2,
      check: "some",
    });
  });

  test("a list of only locked items has nothing to select", () => {
    expect(bulkOf([item("ext", "Shared")], new Set()).total).toBe(0);
  });
});

describe("withToggled", () => {
  test("select all adds every internal id and keeps earlier picks", () => {
    const { ids } = bulkOf(ITEMS, new Set());
    expect([...withToggled(["other"], ids, true)]).toEqual([
      "other",
      "eng",
      "design",
      "deploys",
    ]);
  });

  test("select all never adds a locked shared channel", () => {
    const { ids } = bulkOf(ITEMS, new Set());
    expect(withToggled([], ids, true).has("ext")).toBe(false);
  });

  test("filtered select only touches the matches", () => {
    const shown = ITEMS.filter(({ id }) => id.startsWith("de"));
    expect([
      ...withToggled(["eng"], bulkOf(shown, new Set()).ids, true),
    ]).toEqual(["eng", "design", "deploys"]);
  });

  test("clear removes the given ids and leaves the rest", () => {
    expect([
      ...withToggled(["eng", "design", "other"], ["eng", "design"], false),
    ]).toEqual(["other"]);
  });
});
